/** The Turnstile verify action as this app mounts it: unconfigured, behind its request-shape, cross-origin, rate-limit and CSRF guards. */
import { describe, expect, it } from "bun:test";

import { CSRF_FIELD_DEFAULT } from "@y-core/forge/form";
import { readAttribute, findElement, issueTestCsrfToken } from "@y-core/forge/testing";

import { APP_KEY } from "../../env";
import { app } from "../app";
import { createShowcaseEnv } from "./env";

const MINIMUM_ENV = createShowcaseEnv();

const VERIFY_URL = "https://example.com/showcase/ui/api/turnstile-verify";

const CALLER = { "CF-Connecting-IP": "203.0.113.1" };

const verifyToken = () => issueTestCsrfToken(APP_KEY, new URL(VERIFY_URL).pathname);

const post = async (body: BodyInit, headers: Record<string, string> = {}) =>
  app.request(
    VERIFY_URL,
    { method: "POST", body, headers: { "Sec-Fetch-Site": "same-origin", ...CALLER, "X-CSRF-Token": await verifyToken(), ...headers } },
    MINIMUM_ENV,
  );

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

const alertParts = (html: string) => [
  html.match(/<div[^>]*data-slot="alert"[^>]*>/)?.[0].match(/\sdata-tone="([^"]*)"/)?.[1] ?? null,
  html.match(/<div[^>]*data-slot="alert-title"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? null,
  html.match(/<div[^>]*data-slot="alert-description"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? null,
];

const UNCONFIGURED = [
  "warning",
  "No secret key is configured",
  "The form reached the action, but no Turnstile secret is configured, so nothing was sent to siteverify.",
];

describe("the Turnstile verify action, unconfigured", () => {
  it("answers a same-origin multipart post with the unconfigured verdict", async () => {
    const res = await post(form({ email: "ada@example.com" }));

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(alertParts(await res.text())).toEqual(UNCONFIGURED);
  });

  it("accepts the widget's token field rather than refusing it as undeclared", async () => {
    const res = await post(form({ email: "ada@example.com", "cf-turnstile-response": "a-widget-token" }));

    expect(res.status).toBe(200);
    expect(alertParts(await res.text())).toEqual(UNCONFIGURED);
  });

  it("answers a same-origin urlencoded post", async () => {
    const res = await post("email=ada%40example.com", { "Content-Type": "application/x-www-form-urlencoded" });

    expect(res.status).toBe(200);
    expect(alertParts(await res.text())).toEqual(UNCONFIGURED);
  });
});

describe("the Turnstile verify action's guards", () => {
  it("refuses a body that is not a form encoding with 415", async () => {
    const res = await post(JSON.stringify({ email: "ada@example.com" }), { "Content-Type": "application/json" });
    expect({ status: res.status, body: await res.text() }).toEqual({ status: 415, body: "Unsupported Media Type" });
  });

  it("refuses a cross-site post with 403", async () => {
    const res = await post(form({ email: "ada@example.com" }), { "Sec-Fetch-Site": "cross-site" });
    expect({ status: res.status, body: await res.text() }).toEqual({ status: 403, body: "Forbidden" });
  });

  it("refuses a same-site post with 403, since a sibling subdomain is not this origin", async () => {
    const res = await post(form({ email: "ada@example.com" }), { "Sec-Fetch-Site": "same-site" });
    expect({ status: res.status, body: await res.text() }).toEqual({ status: 403, body: "Forbidden" });
  });

  it("refuses a post carrying no Fetch Metadata with 403, failing closed", async () => {
    const headers = { ...CALLER, "X-CSRF-Token": await verifyToken() };
    const res = await app.request(VERIFY_URL, { method: "POST", body: form({ email: "ada@example.com" }), headers }, MINIMUM_ENV);
    expect({ status: res.status, body: await res.text() }).toEqual({ status: 403, body: "Forbidden" });
  });

  it("answers 503 to a post carrying no CF-Connecting-IP, since the limiter has no caller to key on", async () => {
    const headers = { "Sec-Fetch-Site": "same-origin", "X-CSRF-Token": await verifyToken() };
    const res = await app.request(VERIFY_URL, { method: "POST", body: form({ email: "ada@example.com" }), headers }, MINIMUM_ENV);
    expect({ status: res.status, body: await res.text() }).toEqual({ status: 503, body: "Service Unavailable" });
  });

  it("refuses a post carrying no CSRF token with 403, before any verdict", async () => {
    const headers = { "Sec-Fetch-Site": "same-origin", ...CALLER };
    const res = await app.request(VERIFY_URL, { method: "POST", body: form({ email: "ada@example.com" }), headers }, MINIMUM_ENV);
    expect(res.status).toBe(403);
    expect(alertParts(await res.text())).toEqual([null, null, null]);
  });

  it("answers the verdict for the token the Turnstile page's playground form carries, sent as the form field", async () => {
    const page = await (await app.request("https://example.com/showcase/ui/turnstile", {}, MINIMUM_ENV)).text();
    const token = readAttribute(findElement(page, "form", 'action="/showcase/ui/api/turnstile-verify"'), "value", `name="${CSRF_FIELD_DEFAULT}"`);
    const headers = { "Sec-Fetch-Site": "same-origin", ...CALLER };

    const res = await app.request(
      VERIFY_URL,
      { method: "POST", body: form({ email: "ada@example.com", [CSRF_FIELD_DEFAULT]: token }), headers },
      MINIMUM_ENV,
    );

    expect(res.status).toBe(200);
    expect(alertParts(await res.text())).toEqual(UNCONFIGURED);
  });
});
