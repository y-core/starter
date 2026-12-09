import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { CSRF_FIELD_DEFAULT, FORM_MAX_BYTES_DEFAULT, TURNSTILE_FIELD_DEFAULT } from "@y-core/forge/form";
import { createKvLogChannel } from "@y-core/forge/logging";
import { buildRequest, captureLogs, createTestContext, createFakeKV, issueTestCsrfToken, TURNSTILE_TEST_KEYS } from "@y-core/forge/testing";

import { configStore, securityHeaders } from "../../../src/app/config";
import { RATELIMITS } from "../../../src/app/env.schema";
import type { AppConfig, AppEnv } from "../../../src/app/types";
import { contactAction } from "../../../src/contact/controllers/submit";
import { ContactSchema } from "../../../src/contact/model/schema";
import { createWorker } from "../../../src/worker";
import { APP_KEY, CONFIG_ENV } from "../../env";
import { app } from "../app";
import { SITE_ORIGIN, createMinimumEnv } from "../bindings";
import { PRODUCTION_CSP, normalizedCsp } from "../headers";

const DEV_HOSTNAME = "elsewhere.example";

const BASE_TEST_CONFIG: AppConfig = configStore.get({ SITE_ORIGIN, ...CONFIG_ENV });

const VALID_FORM = new URLSearchParams({
  name: "Jane Example",
  email: "jane@example.com",
  phone: "+1 555 012 3456",
  message: "I would like help building a digital product.",
});

// Used for tests that need to pass Turnstile verification
const VALID_FORM_WITH_TOKEN = new URLSearchParams(VALID_FORM);
VALID_FORM_WITH_TOKEN.set("cf-turnstile-response", "test-token");

const HTMX_HEADERS = { "content-type": "application/x-www-form-urlencoded", "HX-Request": "true" };

const EMAIL_API_URL = "https://api.mailchannels.net/tx/v1/send";
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const EXPECTED_SUCCESS_HTML =
  '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-success)] [--tone-fg:var(--color-success-foreground)] [--tone-text:var(--color-success-text)] [--tone-soft:var(--color-status-success-subtle)] [--tone-soft-fg:var(--color-status-success-subtle-foreground)] [--tone-soft-border:var(--color-status-success-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-success><p>Thanks. We&#39;ll review your note and get back to you soon.</p></div>';
const EXPECTED_EMAIL_ERROR_HTML =
  '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-destructive)] [--tone-fg:var(--color-destructive-foreground)] [--tone-text:var(--color-destructive-text)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft-border:var(--color-status-danger-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="Something went wrong. Please try again or contact us directly."><p>Something went wrong. Please try again or contact us directly.</p></div>';

function refusal(field: string): string {
  return `<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-destructive)] [--tone-fg:var(--color-destructive-foreground)] [--tone-text:var(--color-destructive-text)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft-border:var(--color-status-danger-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="Please correct the following fields."><p>Please correct the following fields.</p><ul class="mt-2 list-disc ps-5"><li>${field}</li></ul></div>`;
}

function refusedPanel(message: string): string {
  return `<div data-announce-failure="${message}"><div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-destructive)] [--tone-fg:var(--color-destructive-foreground)] [--tone-text:var(--color-destructive-text)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft-border:var(--color-status-danger-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="${message}"><p>${message}</p></div></div>`;
}

const MINIMUM_ENV = {
  ...createMinimumEnv(),
  // Present because an absent `RATE_LIMITER` is a 503 on the production entry rather than a skipped
  // guard; the cases that judge the limiter replace it.
  RATE_LIMITER: { limit: async () => ({ success: true }) },
} as unknown as AppEnv;

const CALLER_IP = "203.0.113.1";

let _savedFetch: typeof globalThis.fetch;
let _csrfToken = "";

beforeAll(async () => {
  _savedFetch = globalThis.fetch;
  globalThis.fetch = async (url, ...args) => {
    if (url.toString() === EMAIL_API_URL) {
      return new Response(null, { status: 202 });
    }
    if (url.toString() === TURNSTILE_URL) {
      return new Response(JSON.stringify({ success: true, hostname: "localhost", action: "contact" }));
    }
    return _savedFetch(url, ...args);
  };
  _csrfToken = await issueTestCsrfToken(APP_KEY, "/api/contact");
});

afterAll(() => {
  globalThis.fetch = _savedFetch;
});

function postHeaders(): Record<string, string> {
  // Cloudflare always sends `CF-Connecting-IP`, and the limiter's default keying fails closed without it.
  return { ...HTMX_HEADERS, "X-CSRF-Token": _csrfToken, Origin: SITE_ORIGIN, "CF-Connecting-IP": CALLER_IP };
}

describe("POST /api/contact", () => {
  it("returns the success fragment for a valid form", async () => {
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: postHeaders(), body: VALID_FORM_WITH_TOKEN.toString() },
      MINIMUM_ENV,
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("returns the validation fragment naming only the first failing field", async () => {
    // Three fields are broken; the refusal names one. That is `abortEarly`, not an omission.
    const body = new URLSearchParams({ name: "", email: "not-an-email", phone: "", message: "Too short", "cf-turnstile-response": "test-token" });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("name"));
  });

  it("includes required security headers", async () => {
    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: VALID_FORM.toString() }, MINIMUM_ENV);

    expect(normalizedCsp(response)).toBe(PRODUCTION_CSP);
    expect(response.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("POST /api/contact — the message it delivers", () => {
  async function deliveredPayload(form = VALID_FORM_WITH_TOKEN): Promise<{ status: number; payload: Record<string, unknown> }> {
    const savedFetch = globalThis.fetch;
    const sent: string[] = [];
    globalThis.fetch = async (url, init) => {
      if (url.toString() === EMAIL_API_URL) {
        sent.push(String(init?.body));
        return new Response(null, { status: 202 });
      }
      if (url.toString() === TURNSTILE_URL) return new Response(JSON.stringify({ success: true, hostname: "localhost", action: "contact" }));
      return savedFetch(url, init);
    };
    try {
      const res = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: form.toString() }, MINIMUM_ENV);
      expect(sent).toHaveLength(1);
      return { status: res.status, payload: JSON.parse(sent[0] ?? "{}") as Record<string, unknown> };
    } finally {
      globalThis.fetch = savedFetch;
    }
  }

  it("mails the submission to the configured recipient under a subject naming the enquirer", async () => {
    const { status, payload } = await deliveredPayload();

    expect(status).toBe(200);
    expect(payload.subject).toBe("Enquiry from Jane Example");
    expect(payload.personalizations).toEqual([{ to: [{ email: "to@example.com" }] }]);
  });

  it("makes the enquirer the address a reply to the mail reaches", async () => {
    expect((await deliveredPayload()).payload.reply_to).toEqual({ email: "jane@example.com", name: "Jane Example" });
  });

  it("carries every submitted field in the mail's HTML body, each under its label", async () => {
    expect((await deliveredPayload()).payload.content).toEqual([
      {
        type: "text/html",
        value:
          "<p><strong>Name:</strong> Jane Example</p>" +
          "<p><strong>Email:</strong> jane@example.com</p>" +
          "<p><strong>Phone:</strong> +1 555 012 3456</p>" +
          "<p><strong>Message:</strong></p><p>I would like help building a digital product.</p>",
      },
    ]);
  });

  it("escapes a hostile name and message in the mail's HTML body", async () => {
    const hostile = new URLSearchParams(VALID_FORM_WITH_TOKEN);
    hostile.set("name", "<script>alert(1)</script>");
    hostile.set("message", "<img src=x onerror=alert(1)> and more text here");
    const { payload } = await deliveredPayload(hostile);
    expect(payload.content).toEqual([
      {
        type: "text/html",
        value:
          "<p><strong>Name:</strong> &lt;script&gt;alert(1)&lt;/script&gt;</p>" +
          "<p><strong>Email:</strong> jane@example.com</p>" +
          "<p><strong>Phone:</strong> +1 555 012 3456</p>" +
          "<p><strong>Message:</strong></p><p>&lt;img src=x onerror=alert(1)&gt; and more text here</p>",
      },
    ]);
  });
});

describe("POST /api/contact — the htmx-only, CSRF-token and origin guards", () => {
  it("returns 403 when HX-Request header is absent", async () => {
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", Origin: SITE_ORIGIN }, body: VALID_FORM.toString() },
      MINIMUM_ENV,
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
  });

  it("returns 403 when HX-Request header is not 'true'", async () => {
    const response = await app.request(
      "/api/contact",
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "HX-Request": "false", Origin: SITE_ORIGIN },
        body: VALID_FORM.toString(),
      },
      MINIMUM_ENV,
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
  });

  it("returns 403 when X-CSRF-Token header is absent", async () => {
    const headers = { ...HTMX_HEADERS, Origin: SITE_ORIGIN, "CF-Connecting-IP": CALLER_IP }; // no X-CSRF-Token
    const response = await app.request("/api/contact", { method: "POST", headers, body: VALID_FORM.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(403);
    expect(await response.text()).toBe(refusedPanel(REFUSED));
  });

  it("returns 403 when X-CSRF-Token is forged (invalid value)", async () => {
    const response = await app.request(
      "/api/contact",
      {
        method: "POST",
        headers: { ...HTMX_HEADERS, "X-CSRF-Token": "invalid-forged-token", Origin: SITE_ORIGIN, "CF-Connecting-IP": CALLER_IP },
        body: VALID_FORM.toString(),
      },
      MINIMUM_ENV,
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe(refusedPanel(REFUSED));
  });

  it("returns 403 when Origin is not in the allow-list", async () => {
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...HTMX_HEADERS, "X-CSRF-Token": _csrfToken, Origin: "https://evil.com" }, body: VALID_FORM.toString() },
      MINIMUM_ENV,
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe(refusedPanel(REFUSED));
  });

  it("returns 403 when the request carries neither Origin nor Sec-Fetch-Site", async () => {
    const headers = { ...HTMX_HEADERS, "X-CSRF-Token": _csrfToken, "CF-Connecting-IP": CALLER_IP };
    const response = await app.request("/api/contact", { method: "POST", headers, body: VALID_FORM.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(403);
    expect(await response.text()).toBe(refusedPanel(REFUSED));
  });
});

describe("POST /api/contact — malformed requests", () => {
  it("returns 415 for application/json body", async () => {
    const response = await app.request(
      "/api/contact",
      {
        method: "POST",
        headers: { "content-type": "application/json", "HX-Request": "true", Origin: SITE_ORIGIN },
        body: JSON.stringify({ name: "Jane", email: "jane@example.com", message: "Hello there." }),
      },
      MINIMUM_ENV,
    );

    expect(response.status).toBe(415);
    expect(await response.text()).toBe("Unsupported Media Type");
  });

  it("returns 415 for a request with no body", async () => {
    const response = await app.request("/api/contact", { method: "POST", headers: { "HX-Request": "true", Origin: SITE_ORIGIN } }, MINIMUM_ENV);

    expect(response.status).toBe(415);
  });
});

describe("POST /api/contact — the form body cap", () => {
  function formOfBytes(bytes: number, fields: Record<string, string> = {}): string {
    const form = new URLSearchParams({ ...Object.fromEntries(VALID_FORM_WITH_TOKEN), ...fields, message: "" });
    form.set("message", "a".repeat(bytes - form.toString().length));
    return form.toString();
  }

  const TOO_LARGE_HTML =
    '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-destructive)] [--tone-fg:var(--color-destructive-foreground)] [--tone-text:var(--color-destructive-text)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft-border:var(--color-status-danger-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="The submitted form is too large. Please reduce its size and try again."><p>The submitted form is too large. Please reduce its size and try again.</p></div>';

  it("refuses a body one byte over the cap with 413 and the too-large fragment, under a header token", async () => {
    const body = formOfBytes(FORM_MAX_BYTES_DEFAULT + 1);
    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body }, MINIMUM_ENV);

    expect(body.length).toBe(FORM_MAX_BYTES_DEFAULT + 1);
    expect(response.status).toBe(413);
    expect(await response.text()).toBe(TOO_LARGE_HTML);
  });

  it("admits a body of exactly the cap to validation, which refuses the overlong message with 422", async () => {
    const body = formOfBytes(FORM_MAX_BYTES_DEFAULT);
    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body }, MINIMUM_ENV);

    expect(body.length).toBe(FORM_MAX_BYTES_DEFAULT);
    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("message"));
  });

  it("refuses a body one byte over the cap with 413 at the CSRF guard into the result panel, when the token rides in the body", async () => {
    const { "X-CSRF-Token": _header, ...headers } = postHeaders();
    const body = formOfBytes(FORM_MAX_BYTES_DEFAULT + 1, { [CSRF_FIELD_DEFAULT]: _csrfToken });
    const response = await app.request("/api/contact", { method: "POST", headers, body }, MINIMUM_ENV);

    expect(body.length).toBe(FORM_MAX_BYTES_DEFAULT + 1);
    expect(await refusalOf(response)).toEqual({
      status: 413,
      retarget: "#contact-result",
      reswap: "innerHTML",
      retryAfter: null,
      body: refusedPanel(REFUSED),
    });
  });

  it("admits a body of exactly the cap past the CSRF guard to validation, when the token rides in the body", async () => {
    const { "X-CSRF-Token": _header, ...headers } = postHeaders();
    const body = formOfBytes(FORM_MAX_BYTES_DEFAULT, { [CSRF_FIELD_DEFAULT]: _csrfToken });
    const response = await app.request("/api/contact", { method: "POST", headers, body }, MINIMUM_ENV);

    expect(body.length).toBe(FORM_MAX_BYTES_DEFAULT);
    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("message"));
  });
});

describe("POST /api/contact — boundary values", () => {
  it("accepts a message of exactly 15 characters (minimum)", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      phone: "",
      message: "123456789012345",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("rejects a message of 14 characters (below minimum)", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      phone: "",
      message: "12345678901234",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("message"));
  });

  it("accepts a name of exactly 100 characters (maximum)", async () => {
    const body = new URLSearchParams({
      name: "J".repeat(100),
      email: "jane@example.com",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("rejects a name of 101 characters (above maximum)", async () => {
    const body = new URLSearchParams({
      name: "J".repeat(101),
      email: "jane@example.com",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("name"));
  });

  it("succeeds without an optional phone number", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("accepts a message of exactly 2000 characters (maximum)", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      phone: "",
      message: "A".repeat(2000),
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("rejects a message of 2001 characters (above maximum)", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      phone: "",
      message: "A".repeat(2001),
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("message"));
  });

  it("accepts a phone of exactly 20 characters (maximum)", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      phone: "1".repeat(20),
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("rejects a phone of 21 characters (above maximum)", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      phone: "1".repeat(21),
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("phone"));
  });

  it("accepts an email of exactly 254 characters (maximum)", async () => {
    // 242 local chars + "@example.com" (12 chars) = 254 chars
    const body = new URLSearchParams({
      name: "Jane Example",
      email: `${"a".repeat(242)}@example.com`,
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("rejects an email of 255 characters (above maximum)", async () => {
    // 243 local chars + "@example.com" (12 chars) = 255 chars
    const body = new URLSearchParams({
      name: "Jane Example",
      email: `${"a".repeat(243)}@example.com`,
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("email"));
  });

  // No single check spells the address rule: the HTML living standard admits an apostrophe a stricter
  // regex would refuse, and the domain check refuses a single-label domain the standard would accept.
  it("accepts an apostrophe in the local part, which the HTML living standard admits", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "o'brien@example.com",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("rejects a single-label domain, which no reply could be delivered to", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "ada@localhost",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("email"));
  });

  it("rejects a whitespace-only name after trimming", async () => {
    const body = new URLSearchParams({
      name: "   ",
      email: "jane@example.com",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("name"));
  });
});

describe("POST /api/contact — XSS payloads", () => {
  it("accepts a submission with XSS chars in the name and returns the success fragment", async () => {
    // The outgoing email body's escaping is `tests/unit/email.test.ts`; here it is the response,
    // which is the static success fragment and so definitionally reflects nothing.
    const body = new URLSearchParams({
      name: "<script>alert(1)</script>",
      email: "jane@example.com",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("returns the exact validation error fragment when email is invalid (no XSS reflection)", async () => {
    const body = new URLSearchParams({
      name: "",
      email: '"><script>alert(1)</script>',
      phone: "",
      message: "short",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("name"));
  });
});

describe("POST /api/contact — Turnstile verification", () => {
  const makeRequest = (body: URLSearchParams) =>
    buildRequest("/api/contact", { baseUrl: SITE_ORIGIN, method: "POST", headers: HTMX_HEADERS, body: body.toString() });

  // A tripped bot guard answers in the shape of a validation refusal so a bot cannot read which
  // guard it hit, which is why the status is asserted and never a guard-specific message.
  it("refuses with 422 when the cf-turnstile-response token is missing", async () => {
    const c = createTestContext<AppEnv, AppConfig>(makeRequest(VALID_FORM), { env: CONFIG_ENV as unknown as AppEnv, config: BASE_TEST_CONFIG });
    const response = await contactAction(c);

    expect(response.status).toBe(422);
  });

  it("refuses with 422 when Turnstile verification fails", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ success: false }));

    const body = new URLSearchParams(VALID_FORM);
    body.set("cf-turnstile-response", "bad-token");

    try {
      const c = createTestContext<AppEnv, AppConfig>(makeRequest(body), { env: CONFIG_ENV as unknown as AppEnv, config: BASE_TEST_CONFIG });
      const response = await contactAction(c);

      expect(response.status).toBe(422);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("renders a guard refusal byte-identical to a validation refusal", async () => {
    const c = createTestContext<AppEnv, AppConfig>(makeRequest(VALID_FORM), { env: CONFIG_ENV as unknown as AppEnv, config: BASE_TEST_CONFIG });
    const response = await contactAction(c);

    // `name` is the schema's first declared field — the guard names it whatever actually failed.
    expect(await response.text()).toBe(refusal("name"));
  });

  it("refuses a token solved for another form's action with the uniform 422 refusal", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (url.toString().includes("challenges.cloudflare.com")) {
        return new Response(JSON.stringify({ success: true, hostname: "example.com", action: "auth-signin" }));
      }
      return new Response(null, { status: 202 });
    };

    const body = new URLSearchParams(VALID_FORM);
    body.set("cf-turnstile-response", "valid-token");

    try {
      const c = createTestContext<AppEnv, AppConfig>(makeRequest(body), { env: CONFIG_ENV as unknown as AppEnv, config: BASE_TEST_CONFIG });
      const response = await contactAction(c);

      expect(response.status).toBe(422);
      expect(await response.text()).toBe(refusal("name"));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("proceeds to success when Turnstile verification passes", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (url.toString().includes("challenges.cloudflare.com")) {
        return new Response(JSON.stringify({ success: true, hostname: "example.com", action: "contact" }));
      }
      return new Response(null, { status: 202 });
    };

    const body = new URLSearchParams(VALID_FORM);
    body.set("cf-turnstile-response", "valid-token");

    try {
      const c = createTestContext<AppEnv, AppConfig>(makeRequest(body), { env: CONFIG_ENV as unknown as AppEnv, config: BASE_TEST_CONFIG });
      const response = await contactAction(c);

      expect(response.status).toBe(200);
      expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("POST /api/contact — Cloudflare's Turnstile testing secret", () => {
  const TESTING_ENV = { ...MINIMUM_ENV, TURNSTILE_SECRET_KEY: TURNSTILE_TEST_KEYS.secret.pass } as unknown as AppEnv;

  it("fails the production entry with a 500 before calling siteverify", async () => {
    const originalFetch = globalThis.fetch;
    const called: string[] = [];
    globalThis.fetch = (async (url: URL | RequestInfo) => {
      called.push(url.toString());
      return new Response(JSON.stringify({ success: true, hostname: DEV_HOSTNAME, action: "contact" }));
    }) as typeof globalThis.fetch;

    try {
      const response = await app.request(
        "/api/contact",
        { method: "POST", headers: postHeaders(), body: VALID_FORM_WITH_TOKEN.toString() },
        TESTING_ENV,
      );

      expect(response.status).toBe(500);
      expect(called).not.toContain(TURNSTILE_URL);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("POST /api/contact — rate limiting", () => {
  it("returns 429 when rate limit is exceeded", async () => {
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...postHeaders(), "CF-Connecting-IP": "1.2.3.4" }, body: VALID_FORM_WITH_TOKEN.toString() },
      { ...MINIMUM_ENV, RATE_LIMITER: { limit: async () => ({ success: false }) } },
    );

    expect(response.status).toBe(429);
    expect(await response.text()).toBe(refusedPanel(LIMITED));
  });

  it("returns 503 when the RATE_LIMITER binding is absent on the production entry", async () => {
    const { RATE_LIMITER: _limiter, ...env } = MINIMUM_ENV as unknown as Record<string, unknown>;

    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: postHeaders(), body: VALID_FORM_WITH_TOKEN.toString() },
      env as unknown as AppEnv,
    );

    expect(response.status).toBe(503);
    expect(await response.text()).toBe(refusedPanel(UNAVAILABLE));
  });
});

const REFUSED = "We could not accept this message. Please reload the page and try again.";
const LIMITED = "Too many messages from here. Please wait a moment and try again.";
const UNAVAILABLE = "Something went wrong. Please try again or contact us directly.";

function recordingLimiter(success: boolean) {
  const keys: string[] = [];
  const env = {
    ...MINIMUM_ENV,
    RATE_LIMITER: {
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success };
      },
    },
  } as unknown as AppEnv;
  return { keys, env };
}

async function refusalOf(response: Response) {
  return {
    status: response.status,
    retarget: response.headers.get("hx-retarget"),
    reswap: response.headers.get("hx-reswap"),
    retryAfter: response.headers.get("retry-after"),
    body: await response.text(),
  };
}

const FOREIGN: Record<string, string> = { Origin: "https://evil.com", "Sec-Fetch-Site": "cross-site" };

describe("POST /api/contact — refusals answered in the form's result panel", () => {
  it("swaps an origin refusal into #contact-result", async () => {
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...postHeaders(), ...FOREIGN }, body: VALID_FORM_WITH_TOKEN.toString() },
      MINIMUM_ENV,
    );

    expect(await refusalOf(response)).toEqual({
      status: 403,
      retarget: "#contact-result",
      reswap: "innerHTML",
      retryAfter: null,
      body: refusedPanel(REFUSED),
    });
  });

  it("swaps a spent budget into #contact-result, telling the browser to retry after the limiter's period", async () => {
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: postHeaders(), body: VALID_FORM_WITH_TOKEN.toString() },
      recordingLimiter(false).env,
    );

    expect(await refusalOf(response)).toEqual({
      status: 429,
      retarget: "#contact-result",
      reswap: "innerHTML",
      retryAfter: String(RATELIMITS.RATE_LIMITER.period),
      body: refusedPanel(LIMITED),
    });
  });

  it("swaps an absent limiter binding into #contact-result as 503", async () => {
    const { RATE_LIMITER: _limiter, ...env } = MINIMUM_ENV as unknown as Record<string, unknown>;
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: postHeaders(), body: VALID_FORM_WITH_TOKEN.toString() },
      env as unknown as AppEnv,
    );

    expect(await refusalOf(response)).toEqual({
      status: 503,
      retarget: "#contact-result",
      reswap: "innerHTML",
      retryAfter: null,
      body: refusedPanel(UNAVAILABLE),
    });
  });

  it("swaps a request carrying no CF-Connecting-IP into #contact-result as 503, never asking the limiter", async () => {
    const limiter = recordingLimiter(true);
    const { "CF-Connecting-IP": _ip, ...headers } = postHeaders();
    const response = await app.request("/api/contact", { method: "POST", headers, body: VALID_FORM_WITH_TOKEN.toString() }, limiter.env);

    expect(await refusalOf(response)).toEqual({
      status: 503,
      retarget: "#contact-result",
      reswap: "innerHTML",
      retryAfter: null,
      body: refusedPanel(UNAVAILABLE),
    });
    expect(limiter.keys).toEqual([]);
  });

  it("swaps a CSRF refusal into #contact-result", async () => {
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...postHeaders(), "X-CSRF-Token": "invalid-forged-token" }, body: VALID_FORM_WITH_TOKEN.toString() },
      MINIMUM_ENV,
    );

    expect(await refusalOf(response)).toEqual({
      status: 403,
      retarget: "#contact-result",
      reswap: "innerHTML",
      retryAfter: null,
      body: refusedPanel(REFUSED),
    });
  });
});

describe("POST /api/contact — the guard order: shape, origin, rate limit, then CSRF", () => {
  it("refuses a foreign token-less post the limiter has no budget for at the origin check, never asking the limiter", async () => {
    const limiter = recordingLimiter(false);
    const { "X-CSRF-Token": _token, ...headers } = postHeaders();
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...headers, ...FOREIGN }, body: VALID_FORM_WITH_TOKEN.toString() },
      limiter.env,
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe(refusedPanel(REFUSED));
    expect(limiter.keys).toEqual([]);
  });

  it("refuses a same-origin token-less post the limiter has no budget for with 429, before the CSRF check", async () => {
    const limiter = recordingLimiter(false);
    const { "X-CSRF-Token": _token, ...headers } = postHeaders();
    const response = await app.request("/api/contact", { method: "POST", headers, body: VALID_FORM_WITH_TOKEN.toString() }, limiter.env);

    expect(response.status).toBe(429);
    expect(await response.text()).toBe(refusedPanel(LIMITED));
    expect(limiter.keys).toEqual([CALLER_IP]);
  });

  it("refuses a same-origin token-less post the limiter admits with 403 at the CSRF check, having spent the budget", async () => {
    const limiter = recordingLimiter(true);
    const { "X-CSRF-Token": _token, ...headers } = postHeaders();
    const response = await app.request("/api/contact", { method: "POST", headers, body: VALID_FORM_WITH_TOKEN.toString() }, limiter.env);

    expect(await refusalOf(response)).toEqual({
      status: 403,
      retarget: "#contact-result",
      reswap: "innerHTML",
      retryAfter: null,
      body: refusedPanel(REFUSED),
    });
    expect(limiter.keys).toEqual([CALLER_IP]);
  });

  it("refuses a foreign JSON post with 415 at the shape check, before the origin check could answer in the panel", async () => {
    const limiter = recordingLimiter(true);
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...postHeaders(), ...FOREIGN, "content-type": "application/json" }, body: "{}" },
      limiter.env,
    );

    expect(await refusalOf(response)).toEqual({ status: 415, retarget: null, reswap: null, retryAfter: null, body: "Unsupported Media Type" });
    expect(limiter.keys).toEqual([]);
  });

  it("refuses a foreign post without HX-Request with the plain 403 of the htmx-only check, before the origin check", async () => {
    const { "HX-Request": _hx, ...headers } = postHeaders();
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...headers, ...FOREIGN }, body: VALID_FORM_WITH_TOKEN.toString() },
      MINIMUM_ENV,
    );

    expect(await refusalOf(response)).toEqual({ status: 403, retarget: null, reswap: null, retryAfter: null, body: "Forbidden" });
  });

  it("admits a same-origin post with a valid token the limiter admits, spending one unit of its budget", async () => {
    const limiter = recordingLimiter(true);
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: postHeaders(), body: VALID_FORM_WITH_TOKEN.toString() },
      limiter.env,
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
    expect(limiter.keys).toEqual([CALLER_IP]);
  });
});

describe("POST /api/contact — body-read semantics", () => {
  // `convertFormToObject` leaves an absent field absent rather than substituting `""`, so a non-optional
  // `phone` would 422 every submission that omits the optional input.
  it("succeeds when the optional phone field is absent entirely", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  // A repeated key reaches the schema as an array, which a scalar field refuses. `Object.fromEntries`
  // would be last-wins and turn this into a *successful* request carrying the attacker's reply-to.
  it("refuses a duplicated email key rather than silently taking one of them", async () => {
    const body = new URLSearchParams({ name: "Jane Example", message: "Valid message content for a digital product project." });
    body.append("email", "victim@example.com");
    body.append("email", "attacker@example.com");
    body.set("cf-turnstile-response", "test-token");

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("email"));
  });

  it("refuses an inherited name rather than letting it reach the parsed object", async () => {
    const body = new URLSearchParams(VALID_FORM_WITH_TOKEN);
    body.set("__proto__", "polluted");

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });

  // Everything the form posts beyond the schema is dropped only because a guard consumed it — `_csrf`
  // via `csrfFieldCtx`, the Turnstile token because the action named it.
  it("refuses an undeclared field", async () => {
    const body = new URLSearchParams(VALID_FORM_WITH_TOKEN);
    body.set("role", "admin");

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("role"));
  });
});

describe("contact form — view ↔ schema contract", () => {
  // A crafted body structurally cannot see view↔handler drift — it posts whatever the author typed —
  // so this reads what the page renders and holds it against what the schema declares.
  it("renders exactly the fields the schema declares, plus the guard-consumed ones", async () => {
    const res = await app.request("/", {}, MINIMUM_ENV);
    const html = await res.text();

    const rendered = [...html.matchAll(/<(?:input|textarea)\b[^>]*\bname="([^"]*)"/g)].map((m) => m[1]);
    const declared = Object.keys(ContactSchema.entries);
    const injected = [CSRF_FIELD_DEFAULT, TURNSTILE_FIELD_DEFAULT];

    expect(rendered.filter((name) => !injected.includes(name as string))).toEqual(declared);
  });
});

describe("POST /api/contact — edge cases", () => {
  it("accepts a name containing unicode characters", async () => {
    const body = new URLSearchParams({
      name: "André van der Berg",
      email: "andre@example.com",
      phone: "",
      message: "I need help designing a new product interface.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("rejects an invalid phone number format", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      phone: "not-a-phone!!!",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, MINIMUM_ENV);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("phone"));
  });
});

describe("POST /api/contact — email delivery failure", () => {
  const makeRequest = (body: URLSearchParams) =>
    buildRequest("/api/contact", { baseUrl: SITE_ORIGIN, method: "POST", headers: HTMX_HEADERS, body: body.toString() });

  it("returns 500 when email API returns an error", async () => {
    const savedFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (url.toString() === EMAIL_API_URL) {
        return new Response("Service Unavailable", { status: 503 });
      }
      if (url.toString() === TURNSTILE_URL) return new Response(JSON.stringify({ success: true, hostname: "example.com", action: "contact" }));
      return savedFetch(url);
    };

    try {
      const c = createTestContext<AppEnv, AppConfig>(makeRequest(VALID_FORM_WITH_TOKEN), {
        env: CONFIG_ENV as unknown as AppEnv,
        config: BASE_TEST_CONFIG,
      });
      const response = await contactAction(c);

      expect(response.status).toBe(500);
      expect(await response.text()).toBe(EXPECTED_EMAIL_ERROR_HTML);
    } finally {
      globalThis.fetch = savedFetch;
    }
  });

  it("answers 500 with the error fragment through the production entry when the email API refuses", async () => {
    const savedFetch = globalThis.fetch;
    globalThis.fetch = async (url, ...args) => {
      if (url.toString() === EMAIL_API_URL) return new Response("Service Unavailable", { status: 503 });
      if (url.toString() === TURNSTILE_URL) return new Response(JSON.stringify({ success: true, hostname: "localhost", action: "contact" }));
      return savedFetch(url, ...args);
    };
    try {
      const res = await app.request(
        "/api/contact",
        { method: "POST", headers: postHeaders(), body: VALID_FORM_WITH_TOKEN.toString() },
        MINIMUM_ENV,
      );

      expect(res.status).toBe(500);
      expect(await res.text()).toBe(EXPECTED_EMAIL_ERROR_HTML);
    } finally {
      globalThis.fetch = savedFetch;
    }
  });

  const REJECTION = `no such mailbox: ${VALID_FORM_WITH_TOKEN.get("email")}`;

  // The provider echoes the recipient address back in its rejection body, which `src/email/services/email.ts`
  // logs structurally — so this is the path a real address takes towards the store that outlives it.
  async function capturedDelivery(provider: () => Response, expectStatus: number): Promise<{ stored: string[]; streamed: string[] }> {
    const savedFetch = globalThis.fetch;
    globalThis.fetch = async (url, ...args) => {
      if (url.toString() === EMAIL_API_URL) return provider();
      if (url.toString() === TURNSTILE_URL) return new Response(JSON.stringify({ success: true, hostname: "localhost", action: "contact" }));
      return savedFetch(url, ...args);
    };

    const kv = createFakeKV();
    const capture = captureLogs();
    try {
      const response = await createWorker(securityHeaders, () => [capture.channel, createKvLogChannel(kv)]).request(
        "/api/contact",
        { method: "POST", headers: postHeaders(), body: VALID_FORM_WITH_TOKEN.toString() },
        MINIMUM_ENV,
      );
      expect(response.status).toBe(expectStatus);
    } finally {
      globalThis.fetch = savedFetch;
    }

    const stored = await Promise.all((await kv.list()).keys.map(async (entry) => (await kv.get(entry.name, { type: "text" })) ?? ""));
    return { stored, streamed: capture.records.map((record) => JSON.stringify(record)) };
  }

  const rejectedDelivery = () => capturedDelivery(() => new Response(REJECTION, { status: 503 }), 500);
  const acceptedDelivery = () => capturedDelivery(() => new Response(null, { status: 202 }), 200);

  it("keeps the rejected provider body out of the KV log store (BOUNDARIES §4a)", async () => {
    const { stored } = await rejectedDelivery();

    expect(stored.length).toBeGreaterThan(0);
    expect(stored.join("\n")).not.toContain(REJECTION);
    expect(stored.some((record) => record.includes('"body":"[redacted]"'))).toBe(true);
  });

  // §4a bans the address on **any** channel, the console Workers Logs ingests in full among them: a
  // per-channel wrapper left that half unredacted, so a channel beside the KV one is asserted too.
  it("keeps it out of a channel beside the KV store too (BOUNDARIES §4a)", async () => {
    const { streamed } = await rejectedDelivery();

    expect(streamed.join("\n")).not.toContain(REJECTION);
    expect(streamed.some((line) => line.includes('"body":"[redacted]"'))).toBe(true);
  });

  it("puts none of the submitted name, phone or message on either channel (BOUNDARIES §4a)", async () => {
    const refused = await rejectedDelivery();
    const accepted = await acceptedDelivery();

    const everything = [...refused.stored, ...refused.streamed, ...accepted.stored, ...accepted.streamed].join("\n");
    for (const field of ["name", "phone", "message"] as const) {
      expect(everything).not.toContain(VALID_FORM_WITH_TOKEN.get(field));
    }
  });
});
