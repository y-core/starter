/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { CSRF_FIELD_DEFAULT, TURNSTILE_FIELD_DEFAULT } from "@y-core/forge/form";
import type { R2BucketLike } from "@y-core/forge/storage/r2";
import { attrOf, fakeR2, innerOf, mintTestCsrfToken, render, tagOf } from "@y-core/forge/testing";
import { Alert, Link } from "@y-core/forge/ui/core";

import type { AppEnv } from "../../../src/app/types";
import { app } from "../../../src/worker";
import { CONFIG_ENV, CSRF_SECRET } from "../../env";
import { createTestBindings } from "../bindings";

const SITE_ORIGIN = "https://example.com";
const ONE_MIB = 1024 * 1024;
const BODY_CAP = ONE_MIB + 16 * 1024;
const LINK_SECONDS = 15 * 60;

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const CALLER_IP = "203.0.113.7";

const MOCK_ASSETS = { fetch: async () => new Response("", { status: 200 }) };
const PASSING_LIMITER = { limit: async () => ({ success: true }) };

const SERVER_ERROR_PAGE =
  "<!DOCTYPE html><html><body><h1>500 Internal Server Error</h1><p>An unexpected error occurred.</p><p>Reference: REF</p></body></html>";

const TOO_LARGE_HTML =
  '<div class="rounded-2xl border border-status-danger-border bg-status-danger-subtle px-4 py-3 text-sm text-status-danger-subtle-foreground"><p>The submitted form is too large. Please reduce its size and try again.</p></div>';

const STORE_FAILURE_HTML =
  '<div class="rounded-2xl border border-status-danger-border bg-status-danger-subtle px-4 py-3 text-sm text-status-danger-subtle-foreground"><p>The upload could not be stored. Please try again.</p></div>';

/** The whole refusal body forge's pipeline renders for a declined submission, naming one field. */
function refusal(field: string): string {
  return `<div class="rounded-2xl border border-status-danger-border bg-status-danger-subtle px-4 py-3 text-sm text-status-danger-subtle-foreground"><p>Please correct the following fields.</p><ul class="mt-2 list-disc ps-5"><li>${field}</li></ul></div>`;
}

function envWith(overrides: Record<string, unknown> = {}): AppEnv {
  return {
    ASSETS: MOCK_ASSETS,
    SITE_ORIGIN,
    ...CONFIG_ENV,
    ...createTestBindings(),
    RATE_LIMITER: PASSING_LIMITER,
    ...overrides,
  } as unknown as AppEnv;
}

function pngOf(size: number, name = "photo.png"): File {
  const bytes = new Uint8Array(size);
  bytes.set(PNG_SIGNATURE.subarray(0, Math.min(size, PNG_SIGNATURE.length)));
  return new File([bytes], name, { type: "image/png" });
}

/** A multipart body carrying `file` under the form's field name, plus the Turnstile token. */
function formWith(file: Blob | string | null, extra: Record<string, string> = {}): FormData {
  const form = new FormData();
  if (file !== null) form.set("file", file);
  form.set(TURNSTILE_FIELD_DEFAULT, "test-token");
  for (const [name, value] of Object.entries(extra)) form.set(name, value);
  return form;
}

let csrfToken = "";
let savedFetch: typeof globalThis.fetch;

beforeAll(async () => {
  savedFetch = globalThis.fetch;
  globalThis.fetch = async (url, ...args) => {
    if (url.toString() === TURNSTILE_URL) return new Response(JSON.stringify({ success: true, hostname: "localhost" }));
    return savedFetch(url, ...args);
  };
  csrfToken = await mintTestCsrfToken(CSRF_SECRET, "/api/uploads");
});

afterAll(() => {
  globalThis.fetch = savedFetch;
});

function uploadHeaders(): Record<string, string> {
  return { "HX-Request": "true", Origin: SITE_ORIGIN, "CF-Connecting-IP": CALLER_IP, "X-CSRF-Token": csrfToken };
}

function post(body: FormData, env: AppEnv, headers: Record<string, string> = uploadHeaders()): Promise<Response> {
  return app.request("/api/uploads", { method: "POST", headers, body }, env);
}

async function storedKeys(bucket: R2BucketLike): Promise<string[]> {
  return (await bucket.list()).objects.map((object) => object.key);
}

/** The success fragment the spec describes, with the signed href and the key it names held as placeholders. */
function successFragment(): Promise<string> {
  return render(
    <Alert tone='success' data-success={true}>
      <p>
        <Link href='HREF' download={true}>
          NAME
        </Link>{" "}
        is ready; this link expires in 15 minutes.
      </p>
    </Alert>,
  );
}

/** The fragment's raw `href` attribute and link text, which a run cannot predict. */
function linkOf(fragment: string): { rawHref: string; href: URL; name: string } {
  const anchor = tagOf(fragment, 'data-slot="link"');
  const rawHref = attrOf(anchor, "href");
  const name = innerOf(/<a\b[^>]*>[\s\S]*?<\/a>/.exec(fragment)?.[0] ?? "");
  return { rawHref, href: new URL(rawHref.replaceAll("&amp;", "&")), name };
}

describe("POST /api/uploads — a stored upload", () => {
  it("answers the success fragment linking to the stored object, the rest of it exact", async () => {
    const bucket = fakeR2();

    const response = await post(formWith(pngOf(4)), envWith({ UPLOADS: bucket }));
    const fragment = await response.text();
    const { rawHref, name } = linkOf(fragment);

    expect(response.status).toBe(200);
    expect(fragment.replace(`href="${rawHref}"`, 'href="HREF"').replace(`>${name}</a>`, ">NAME</a>")).toBe(await successFragment());
  });

  it("stores exactly one object, under a UUID key in the uploads prefix with the PNG extension", async () => {
    const bucket = fakeR2();

    await post(formWith(pngOf(4)), envWith({ UPLOADS: bucket }));
    const keys = await storedKeys(bucket);

    expect(keys.length).toBe(1);
    expect(keys[0]).toMatch(new RegExp(`^uploads/${UUID}\\.png$`));
  });

  it("names the stored object in the link text, and signs a link to it on the file route, expiring in 15 minutes", async () => {
    const bucket = fakeR2();
    const before = Math.floor(Date.now() / 1000);

    const { href, name } = linkOf(await (await post(formWith(pngOf(4)), envWith({ UPLOADS: bucket }))).text());
    const after = Math.floor(Date.now() / 1000);
    const exp = Number(href.searchParams.get("exp"));

    expect(await storedKeys(bucket)).toEqual([`uploads/${name}`]);
    expect(`${href.origin}${href.pathname}`).toBe(`${SITE_ORIGIN}/uploads/file`);
    expect(href.searchParams.get("key")).toBe(name);
    expect(exp >= before + LINK_SECONDS && exp <= after + LINK_SECONDS).toBe(true);
    expect(href.searchParams.get("kid")).not.toBe("");
    expect(href.searchParams.get("sig")).not.toBe("");
  });

  it("accepts a file of exactly 1 MiB with the CSRF token posted as a form field", async () => {
    const bucket = fakeR2();
    const { "X-CSRF-Token": _header, ...headers } = uploadHeaders();

    const response = await post(formWith(pngOf(ONE_MIB), { [CSRF_FIELD_DEFAULT]: csrfToken }), envWith({ UPLOADS: bucket }), headers);

    expect(response.status).toBe(200);
    expect((await storedKeys(bucket)).length).toBe(1);
  });

  it("keys the upload by UUID alone, carrying no part of a traversal filename", async () => {
    const bucket = fakeR2();

    await post(formWith(pngOf(4, "../../etc/passwd.png")), envWith({ UPLOADS: bucket }));
    const keys = await storedKeys(bucket);

    expect(keys.length).toBe(1);
    expect(keys[0]).toMatch(new RegExp(`^uploads/${UUID}\\.png$`));
  });

  it("stores two uploads of the same name under two different keys", async () => {
    const bucket = fakeR2();
    const env = envWith({ UPLOADS: bucket });

    await post(formWith(pngOf(4, "same.png")), env);
    await post(formWith(pngOf(4, "same.png")), env);

    expect(new Set(await storedKeys(bucket)).size).toBe(2);
  });

  it("writes no part of the submitted filename to any log channel", async () => {
    const filename = "jane-doe-passport-scan.png";
    const logged: string[] = [];
    const saved = { log: console.log, info: console.info, warn: console.warn, error: console.error };
    const capture = (...args: unknown[]) => logged.push(args.map(String).join(" "));
    Object.assign(console, { log: capture, info: capture, warn: capture, error: capture });

    try {
      expect((await post(formWith(pngOf(4, filename)), envWith({ UPLOADS: fakeR2() }))).status).toBe(200);
    } finally {
      Object.assign(console, saved);
    }

    expect(logged.length).toBeGreaterThan(0);
    expect(logged.join("\n")).not.toContain("passport");
  });
});

describe("POST /api/uploads — refused files", () => {
  it("refuses a file one byte over 1 MiB on the file field, storing nothing", async () => {
    const bucket = fakeR2();

    const response = await post(formWith(pngOf(ONE_MIB + 1)), envWith({ UPLOADS: bucket }));

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("file"));
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("refuses an SVG image, storing nothing", async () => {
    const bucket = fakeR2();
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], "x.svg", { type: "image/svg+xml" });

    const response = await post(formWith(svg), envWith({ UPLOADS: bucket }));

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("file"));
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("refuses an HTML file, storing nothing", async () => {
    const bucket = fakeR2();
    const page = new File(["<script>alert(1)</script>"], "x.html", { type: "text/html" });

    const response = await post(formWith(page), envWith({ UPLOADS: bucket }));

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("file"));
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("refuses an empty file, storing nothing", async () => {
    const bucket = fakeR2();

    const response = await post(formWith(pngOf(0)), envWith({ UPLOADS: bucket }));

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("file"));
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("refuses a submission with no file, storing nothing", async () => {
    const bucket = fakeR2();

    const response = await post(formWith(null), envWith({ UPLOADS: bucket }));

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("file"));
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("refuses a plain string posted as the file, storing nothing", async () => {
    const bucket = fakeR2();

    const response = await post(formWith("not a file"), envWith({ UPLOADS: bucket }));

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("file"));
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("refuses an undeclared field beside a valid file, storing nothing", async () => {
    const bucket = fakeR2();

    const response = await post(formWith(pngOf(4), { key: "chosen-by-caller.png" }), envWith({ UPLOADS: bucket }));

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("key"));
    expect(await storedKeys(bucket)).toEqual([]);
  });
});

describe("POST /api/uploads — the body cap", () => {
  it("answers 413 for a body over the cap, with the token in the header", async () => {
    const bucket = fakeR2();

    const response = await post(formWith(pngOf(BODY_CAP + 1)), envWith({ UPLOADS: bucket }));

    expect(response.status).toBe(413);
    expect(await response.text()).toBe(TOO_LARGE_HTML);
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("answers 413 rather than 403 from the CSRF guard for a body over the cap with the token as a field", async () => {
    const bucket = fakeR2();
    const { "X-CSRF-Token": _header, ...headers } = uploadHeaders();

    const response = await post(formWith(pngOf(BODY_CAP + 1), { [CSRF_FIELD_DEFAULT]: csrfToken }), envWith({ UPLOADS: bucket }), headers);

    expect(response.status).toBe(413);
    expect(await response.text()).toBe("Payload Too Large");
    expect(await storedKeys(bucket)).toEqual([]);
  });
});

describe("POST /api/uploads — the store failing", () => {
  it("answers 503 with the store-failure fragment when the bucket refuses the put", async () => {
    const bucket: R2BucketLike = {
      ...fakeR2(),
      put: async () => {
        throw new Error("bucket unavailable");
      },
    };

    const response = await post(formWith(pngOf(4)), envWith({ UPLOADS: bucket }));

    expect(response.status).toBe(503);
    expect(await response.text()).toBe(STORE_FAILURE_HTML);
  });
});

describe("POST /api/uploads — the route's guards", () => {
  it("refuses a JSON body with 415", async () => {
    const response = await app.request(
      "/api/uploads",
      { method: "POST", headers: { ...uploadHeaders(), "content-type": "application/json" }, body: JSON.stringify({ file: "x" }) },
      envWith(),
    );

    expect(response.status).toBe(415);
    expect(await response.text()).toBe("Unsupported Media Type");
  });

  it("refuses a cross-site Origin with 403", async () => {
    const response = await post(formWith(pngOf(4)), envWith(), { ...uploadHeaders(), Origin: "https://evil.example" });

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
  });

  it("refuses Sec-Fetch-Site: cross-site with 403", async () => {
    const { Origin: _origin, ...headers } = uploadHeaders();

    const response = await post(formWith(pngOf(4)), envWith(), { ...headers, "Sec-Fetch-Site": "cross-site" });

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
  });

  it("refuses a request carrying neither Origin nor Sec-Fetch-Site with 403", async () => {
    const { Origin: _origin, ...headers } = uploadHeaders();

    const response = await post(formWith(pngOf(4)), envWith(), headers);

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
  });

  it("answers 429 when the rate limiter refuses", async () => {
    const response = await post(formWith(pngOf(4)), envWith({ RATE_LIMITER: { limit: async () => ({ success: false }) } }));

    expect(response.status).toBe(429);
    expect(await response.text()).toBe("Too many requests. Please try again later.");
  });

  it("answers 503 when the RATE_LIMITER binding is absent", async () => {
    const { RATE_LIMITER: _limiter, ...env } = envWith() as unknown as Record<string, unknown>;

    const response = await post(formWith(pngOf(4)), env as unknown as AppEnv);

    expect(response.status).toBe(503);
  });

  it("refuses a request carrying no CSRF token with 403, storing nothing", async () => {
    const bucket = fakeR2();
    const { "X-CSRF-Token": _header, ...headers } = uploadHeaders();

    const response = await post(formWith(pngOf(4)), envWith({ UPLOADS: bucket }), headers);

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("refuses a CSRF token minted for /api/contact with 403", async () => {
    const response = await post(formWith(pngOf(4)), envWith(), {
      ...uploadHeaders(),
      "X-CSRF-Token": await mintTestCsrfToken(CSRF_SECRET, "/api/contact"),
    });

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
  });

  it("refuses with 422 when siteverify answers success: false, storing nothing", async () => {
    const bucket = fakeR2();
    const outer = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ success: false }));

    try {
      const response = await post(formWith(pngOf(4)), envWith({ UPLOADS: bucket }));

      expect(response.status).toBe(422);
      expect(await response.text()).toBe(refusal("file"));
    } finally {
      globalThis.fetch = outer;
    }
    expect(await storedKeys(bucket)).toEqual([]);
  });
});

describe("the UPLOADS bucket check", () => {
  it("fails POST /api/uploads closed with 500 before the route's own guards run", async () => {
    const { UPLOADS: _bucket, ...env } = envWith() as unknown as Record<string, unknown>;
    const { "X-CSRF-Token": _header, ...headers } = uploadHeaders();

    const response = await post(formWith(pngOf(4)), env as unknown as AppEnv, headers);

    const body = await response.text();

    expect(response.status).toBe(500);
    expect(body.replace(new RegExp(`Reference: ${UUID}<`), "Reference: REF<")).toBe(SERVER_ERROR_PAGE);
    expect(body).toMatch(new RegExp(`Reference: ${UUID}<`));
  });

  it("leaves the rest of the site serving when the bucket is not bound", async () => {
    const { UPLOADS: _bucket, ...env } = envWith() as unknown as Record<string, unknown>;

    const response = await app.request("/", {}, env as unknown as AppEnv);

    expect(response.status).toBe(200);
  });
});
