import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { importKeyRing } from "@y-core/forge/crypto/keyring";
import { TURNSTILE_FIELD_DEFAULT } from "@y-core/forge/form";
import { createSignedObjectUrl, type R2BucketLike } from "@y-core/forge/storage/r2";
import { attrOf, fakeR2, mintTestCsrfToken, tagOf } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { app } from "../../../src/worker";
import { CONFIG_ENV, CSRF_SECRET, SIGNED_URL_KEY_RING } from "../../env";
import { createTestBindings } from "../bindings";

const SITE_ORIGIN = "https://example.com";
const FILE_ROUTE = `${SITE_ORIGIN}/uploads/file`;
const LINK_SECONDS = 15 * 60;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const OTHER_SECRET = "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0";
const ROTATED_IN = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
const OTHER_BYTES = new TextEncoder().encode("a different caller's object");

const SERVER_ERROR_PAGE =
  "<!DOCTYPE html><html><body><h1>500 Internal Server Error</h1><p>An unexpected error occurred.</p><p>Reference: REF</p></body></html>";

function envWith(overrides: Record<string, unknown> = {}): AppEnv {
  return {
    ASSETS: { fetch: async () => new Response("", { status: 200 }) },
    SITE_ORIGIN,
    ...CONFIG_ENV,
    ...createTestBindings(),
    RATE_LIMITER: { limit: async () => ({ success: true }) },
    ...overrides,
  } as unknown as AppEnv;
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

/** Uploads `bytes` as a PNG through the real form route, answering the signed link it rendered. */
async function uploadThroughRoute(env: AppEnv, bytes: Uint8Array<ArrayBuffer> = PNG_BYTES): Promise<URL> {
  const form = new FormData();
  form.set("file", new File([bytes], "photo.png", { type: "image/png" }));
  form.set(TURNSTILE_FIELD_DEFAULT, "test-token");
  const response = await app.request(
    "/api/uploads",
    {
      method: "POST",
      headers: { "HX-Request": "true", Origin: SITE_ORIGIN, "CF-Connecting-IP": "203.0.113.9", "X-CSRF-Token": csrfToken },
      body: form,
    },
    env,
  );
  if (response.status !== 200) throw new Error(`upload fixture: the upload route answered ${response.status}`);
  return new URL(attrOf(tagOf(await response.text(), 'data-slot="link"'), "href").replaceAll("&amp;", "&"));
}

/** A link to `key` signed under `secrets`, the way a link minted by a deploy holding that ring would be. */
async function signedLink(key: string, secrets: [string, ...string[]] = [SIGNED_URL_KEY_RING]): Promise<URL> {
  return new URL(await createSignedObjectUrl(await importKeyRing(secrets), FILE_ROUTE, key, { expiresInSeconds: LINK_SECONDS }));
}

async function seeded(objects: Record<string, Uint8Array>): Promise<R2BucketLike> {
  const bucket = fakeR2();
  for (const [key, bytes] of Object.entries(objects)) await bucket.put(`uploads/${key}`, bytes, { httpMetadata: { contentType: "image/png" } });
  return bucket;
}

function download(link: URL, env: AppEnv): Promise<Response> {
  return app.request(`${link.pathname}${link.search}`, {}, env);
}

/** The `reason` every log record written while `run` ran carried, in order. */
async function loggedReasons(run: () => Promise<unknown>): Promise<string[]> {
  const lines: string[] = [];
  const saved = { log: console.log, info: console.info, warn: console.warn, error: console.error };
  const capture = (...args: unknown[]) => lines.push(args.map(String).join(" "));
  Object.assign(console, { log: capture, info: capture, warn: capture, error: capture });
  try {
    await run();
  } finally {
    Object.assign(console, saved);
  }
  return lines.flatMap((line) => [...line.matchAll(/"reason":"([^"]*)"/g)].map(([, reason]) => reason ?? ""));
}

describe("GET /uploads/file — a verified link", () => {
  it("serves the uploaded bytes unchanged", async () => {
    const env = envWith({ UPLOADS: fakeR2() });

    const response = await download(await uploadThroughRoute(env), env);

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("declares the type the upload was stored with, and forbids sniffing past it", async () => {
    const env = envWith({ UPLOADS: fakeR2() });

    const response = await download(await uploadThroughRoute(env), env);

    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("serves it as an attachment named for its key, in both RFC 6266 filename forms", async () => {
    const env = envWith({ UPLOADS: fakeR2() });
    const link = await uploadThroughRoute(env);
    const key = link.searchParams.get("key") ?? "";

    const response = await download(link, env);

    expect(key).toMatch(new RegExp(`^${UUID}\\.png$`));
    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="${key}"; filename*=UTF-8''${key}`);
  });

  it("forbids any cache from storing it", async () => {
    const env = envWith({ UPLOADS: fakeR2() });

    const response = await download(await uploadThroughRoute(env), env);

    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("answers 404 for a correctly signed link to an object the bucket does not hold", async () => {
    const response = await download(await signedLink("00000000-0000-4000-8000-000000000000.png"), envWith({ UPLOADS: fakeR2() }));

    expect(response.status).toBe(404);
  });

  it("answers 503 rather than reading outside the prefix for a correctly signed traversal key", async () => {
    const env = envWith({ UPLOADS: fakeR2() });
    await (env as unknown as { UPLOADS: R2BucketLike }).UPLOADS.put("secret.png", PNG_BYTES);

    const response = await download(await signedLink("../secret.png"), env);

    expect(response.status).toBe(503);
    expect(await response.text()).toBe("Service Unavailable");
  });
});

describe("GET /uploads/file — refused links", () => {
  it("refuses an expired link with 403, logging that it expired", async () => {
    const env = envWith({ UPLOADS: await seeded({ "a.png": PNG_BYTES }) });
    const realNow = Date.now;
    Date.now = () => realNow() - TWO_HOURS_MS;
    let link: URL;
    try {
      link = await signedLink("a.png");
    } finally {
      Date.now = realNow;
    }

    let response = new Response();
    const reasons = await loggedReasons(async () => {
      response = await download(link, env);
    });

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
    expect(reasons).toEqual(["expired"]);
  });

  it("refuses a link whose key was swapped for another object's, serving none of that object", async () => {
    const env = envWith({ UPLOADS: await seeded({ "mine.png": PNG_BYTES, "theirs.png": OTHER_BYTES }) });
    const link = await signedLink("mine.png");
    link.searchParams.set("key", "theirs.png");

    let response = new Response();
    const reasons = await loggedReasons(async () => {
      response = await download(link, env);
    });

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
    expect(reasons).toEqual(["invalid-signature"]);
  });

  it("refuses a link with one character of its signature flipped", async () => {
    const env = envWith({ UPLOADS: await seeded({ "a.png": PNG_BYTES }) });
    const link = await signedLink("a.png");
    const sig = link.searchParams.get("sig") ?? "";
    link.searchParams.set("sig", `${sig.startsWith("a") ? "b" : "a"}${sig.slice(1)}`);

    let response = new Response();
    const reasons = await loggedReasons(async () => {
      response = await download(link, env);
    });

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
    expect(reasons).toEqual(["invalid-signature"]);
  });

  it("refuses a link carrying no signature", async () => {
    const env = envWith({ UPLOADS: await seeded({ "a.png": PNG_BYTES }) });
    const link = await signedLink("a.png");
    link.searchParams.delete("sig");

    let response = new Response();
    const reasons = await loggedReasons(async () => {
      response = await download(link, env);
    });

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
    expect(reasons).toEqual(["invalid-format"]);
  });

  it("refuses a link signed under a secret the ring does not hold", async () => {
    const env = envWith({ UPLOADS: await seeded({ "a.png": PNG_BYTES }) });

    let response = new Response();
    const reasons = await loggedReasons(async () => {
      response = await download(await signedLink("a.png", [OTHER_SECRET]), env);
    });

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
    expect(reasons).toEqual(["unknown-key"]);
  });

  it("carries the security headers on the refusal, not only on a served file", async () => {
    const link = await signedLink("a.png");
    link.searchParams.delete("sig");

    const response = await download(link, envWith({ UPLOADS: await seeded({ "a.png": PNG_BYTES }) }));

    expect(response.status).toBe(403);
    expect(response.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).not.toBeNull();
  });

  it("refuses a link signed by the CSRF secret, which never signs a download", async () => {
    const env = envWith({ UPLOADS: await seeded({ "a.png": PNG_BYTES }) });

    const response = await download(await signedLink("a.png", [CSRF_SECRET]), env);

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
  });
});

describe("GET /uploads/file — key rotation", () => {
  it("still serves a link the demoted secret signed, once a new secret is prepended", async () => {
    const env = envWith({ UPLOADS: await seeded({ "a.png": PNG_BYTES }), SIGNED_URL_KEY_RING: `${ROTATED_IN},${SIGNED_URL_KEY_RING}` });

    const response = await download(await signedLink("a.png"), env);

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("signs a new upload under the prepended secret, not the demoted one", async () => {
    const env = envWith({ UPLOADS: fakeR2(), SIGNED_URL_KEY_RING: `${ROTATED_IN},${SIGNED_URL_KEY_RING}` });

    const fresh = await uploadThroughRoute(env);
    const demoted = await signedLink("a.png");
    const rotated = await signedLink("a.png", [ROTATED_IN]);

    expect(fresh.searchParams.get("kid")).toBe(rotated.searchParams.get("kid"));
    expect(fresh.searchParams.get("kid")).not.toBe(demoted.searchParams.get("kid"));
  });
});

describe("GET /uploads/file — the UPLOADS bucket check", () => {
  it("fails closed with 500 before the signature guard runs when the bucket is not bound", async () => {
    const { UPLOADS: _bucket, ...env } = envWith() as unknown as Record<string, unknown>;

    const response = await app.request("/uploads/file", {}, env as unknown as AppEnv);
    const body = await response.text();

    expect(response.status).toBe(500);
    expect(body.replace(new RegExp(`Reference: ${UUID}<`), "Reference: REF<")).toBe(SERVER_ERROR_PAGE);
    expect(body).toMatch(new RegExp(`Reference: ${UUID}<`));
  });
});
