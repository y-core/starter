/** The auth group's form pipeline inside workerd, on a sign-in POST whose answer reads no account. */
import { expect, test } from "@playwright/test";
import { CSRF_FIELD_DEFAULT, FORM_MAX_BYTES_DEFAULT } from "@y-core/forge/testing/form";
import { serveWorker } from "@y-core/forge/testing/harness";
import type { ServedWorker } from "@y-core/forge/testing/harness";

import { TURNSTILE_TESTING_ENV } from "../../env";

const SIGNIN_PATH = "/auth/signin";

const TURNSTILE_FIELD = "cf-turnstile-response";

let served: ServedWorker;

/** A distinct caller per case, because the auth group's limit counts the minting GET as well as the POST. */
function caller(n: number): string {
  return `10.0.0.${n}`;
}

test.beforeAll(async () => {
  test.setTimeout(200_000);
  served = await serveWorker({ config: "./wrangler.jsonc", dev: true, vars: TURNSTILE_TESTING_ENV });
});

test.afterAll(async () => {
  await served?.harness.close();
});

/** The session cookie and the `_csrf` token `GET /auth/signin` issues to `ip`. */
async function mint(ip: string): Promise<{ cookie: string; token: string }> {
  const res = await fetch(`${served.origin}${SIGNIN_PATH}`, { headers: { "CF-Connecting-IP": ip } });
  const html = await res.text();
  const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  const token = new RegExp(`name="${CSRF_FIELD_DEFAULT}" value="([^"]*)"`).exec(html)?.[1];
  if (!cookie.startsWith("__Host-session=") || token === undefined) throw new Error("auth fixture: the sign-in page issued no session or no token");
  return { cookie, token };
}

async function signin(ip: string, cookie: string, body: URLSearchParams): Promise<Response> {
  return fetch(`${served.origin}${SIGNIN_PATH}`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      Origin: served.origin,
      "Sec-Fetch-Site": "same-origin",
      "CF-Connecting-IP": ip,
      cookie,
    },
    body: body.toString(),
  });
}

test.describe("POST /auth/signin under workerd", () => {
  test("accepts a CSRF token sent only in the body field, answering 303 to /auth/verify", async () => {
    const { cookie, token } = await mint(caller(1));

    const res = await signin(
      caller(1),
      cookie,
      new URLSearchParams({ email: "ada@example.com", [CSRF_FIELD_DEFAULT]: token, [TURNSTILE_FIELD]: "any-string" }),
    );

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/verify");
  });

  test("admits a sign-in whose Turnstile token the always-pass testing secret verifies, answering 303 to /auth/verify", async () => {
    const { cookie, token } = await mint(caller(4));

    const res = await signin(
      caller(4),
      cookie,
      new URLSearchParams({ email: "ada@example.com", [CSRF_FIELD_DEFAULT]: token, [TURNSTILE_FIELD]: "a-solved-widget" }),
    );

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/verify");
  });

  test("refuses a sign-in carrying no Turnstile token with 422 and the challenge refusal", async () => {
    const { cookie, token } = await mint(caller(5));

    const res = await signin(caller(5), cookie, new URLSearchParams({ email: "ada@example.com", [CSRF_FIELD_DEFAULT]: token }));

    expect(res.status).toBe(422);
    expect(/<p data-slot="field-error"[^>]*>(?:<svg[\s\S]*?<\/svg>)?([^<]*)<\/p>/.exec(await res.text())?.[1]).toBe(
      "Verification failed. Please try again.",
    );
  });

  test("refuses a sign-in carrying no token anywhere with 403", async () => {
    const { cookie } = await mint(caller(2));

    const res = await signin(caller(2), cookie, new URLSearchParams({ email: "ada@example.com" }));

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  test("refuses a body over the form cap with 413, token and all", async () => {
    const { cookie, token } = await mint(caller(3));
    const body = new URLSearchParams({ email: "ada@example.com", [CSRF_FIELD_DEFAULT]: token, pad: "x".repeat(FORM_MAX_BYTES_DEFAULT) });

    const res = await signin(caller(3), cookie, body);

    expect(res.status).toBe(413);
    expect(await res.text()).toBe("Payload Too Large");
  });
});
