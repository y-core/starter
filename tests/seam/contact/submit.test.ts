import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { CSRF_FIELD_DEFAULT, FORM_MAX_BYTES_DEFAULT, TURNSTILE_FIELD_DEFAULT } from "@y-core/forge/form";
import { createKvLogChannel, createLogger } from "@y-core/forge/logging";
import type { Logger } from "@y-core/forge/logging";
import { createMailChannelsTransport } from "@y-core/forge/services/mail";
import type { MailFetch, MailTransport } from "@y-core/forge/services/mail";
import { createRecordingMailTransport } from "@y-core/forge/services/mail/dev";
import { buildRequest, captureLogs, createTestContext, createFakeKV, createFakeRateLimit, issueTestCsrfToken } from "@y-core/forge/testing";
import { TURNSTILE_TEST_KEYS } from "@y-core/forge/testing/form";

import { configStore } from "../../../src/app/config";
import { RATELIMITS } from "../../../src/app/env.schema";
import type { AppConfig, AppEnv } from "../../../src/app/types";
import { createContactAction } from "../../../src/contact/controllers/submit";
import { ContactSchema } from "../../../src/contact/model/schema";
import { APP_KEY, CONFIG_ENV, createTestEnv } from "../../env";
import { createAdmittingLimiter, createSpentLimiter } from "../../limiter";
import { app } from "../app";
import { SITE_ORIGIN, createMinimumEnv } from "../bindings";
import { productionCsp, normalizedCsp } from "../headers";

const DEV_HOSTNAME = "elsewhere.example";

const baseTestConfig: AppConfig = configStore.get({ SITE_ORIGIN, ...CONFIG_ENV });

const validForm = new URLSearchParams({
  name: "Jane Example",
  email: "jane@example.com",
  phone: "+1 555 012 3456",
  message: "I would like help building a digital product.",
});

const validFormWithToken = new URLSearchParams(validForm);
validFormWithToken.set("cf-turnstile-response", "test-token");

const HTMX_HEADERS = { "content-type": "application/x-www-form-urlencoded", "HX-Request": "true" };

const EMAIL_API_URL = "https://api.mailchannels.net/tx/v1/send";
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const EXPECTED_SUCCESS_HTML =
  '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone-fg:var(--color-success-foreground)] [--tone-soft-border:var(--color-status-success-border)] [--tone-soft-fg:var(--color-status-success-subtle-foreground)] [--tone-soft:var(--color-status-success-subtle)] [--tone-text:var(--color-success-text)] [--tone:var(--color-success)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-success><p>Thanks. We&#39;ll review your note and get back to you soon.</p></div>';
const EXPECTED_EMAIL_ERROR_HTML =
  '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone-fg:var(--color-destructive-foreground)] [--tone-soft-border:var(--color-status-danger-border)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-text:var(--color-destructive-text)] [--tone:var(--color-destructive)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="Something went wrong. Please try again or contact us directly."><p>Something went wrong. Please try again or contact us directly.</p></div>';

function refusal(field: string): string {
  return `<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone-fg:var(--color-destructive-foreground)] [--tone-soft-border:var(--color-status-danger-border)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-text:var(--color-destructive-text)] [--tone:var(--color-destructive)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="Please correct the following fields."><p>Please correct the following fields.</p><ul class="mt-2 list-disc ps-5"><li>${field}</li></ul></div>`;
}

function refusedPanel(message: string): string {
  return `<div data-announce-failure="${message}"><div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone-fg:var(--color-destructive-foreground)] [--tone-soft-border:var(--color-status-danger-border)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-text:var(--color-destructive-text)] [--tone:var(--color-destructive)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="${message}"><p>${message}</p></div></div>`;
}

const minimumEnv = createTestEnv({
  ...createMinimumEnv(),
  // Present because an absent `RATE_LIMITER` is a 503 on the production entry rather than a skipped
  // guard; the cases that judge the limiter replace it.
  RATE_LIMITER: createAdmittingLimiter(),
});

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
      // warden-allow apps-testing-origin-spelling — the hostname siteverify answers, not an origin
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

async function submitWith(mail: MailTransport, form = validFormWithToken, logger?: Logger): Promise<Response> {
  const savedFetch = globalThis.fetch;
  globalThis.fetch = async (url, ...args) => {
    if (url.toString() === TURNSTILE_URL) return new Response(JSON.stringify({ success: true, hostname: "example.com", action: "contact" }));
    return savedFetch(url, ...args);
  };
  try {
    const request = buildRequest("/api/contact", { baseUrl: SITE_ORIGIN, method: "POST", headers: HTMX_HEADERS, body: form.toString() });
    const c = createTestContext<AppEnv, AppConfig>(request, {
      env: createTestEnv(CONFIG_ENV),
      config: baseTestConfig,
      ...(logger === undefined ? {} : { logger }),
    });
    return await createContactAction(() => mail)(c);
  } finally {
    globalThis.fetch = savedFetch;
  }
}

describe("POST /api/contact", () => {
  it("returns the success fragment for a valid form", async () => {
    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: validFormWithToken.toString() }, minimumEnv);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("returns the validation fragment naming only the first failing field", async () => {
    const body = new URLSearchParams({ name: "", email: "not-an-email", phone: "", message: "Too short", "cf-turnstile-response": "test-token" });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("name"));
  });

  it("includes required security headers", async () => {
    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: validForm.toString() }, minimumEnv);

    expect(normalizedCsp(response)).toBe(productionCsp);
    expect(response.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("POST /api/contact — the message it delivers", () => {
  async function deliveredMessage(form = validFormWithToken) {
    const mail = createRecordingMailTransport();
    const res = await submitWith(mail, form);
    expect(mail.sent).toHaveLength(1);
    return { status: res.status, message: mail.sent[0] };
  }

  it("mails the submission to the configured recipient under a subject naming the enquirer", async () => {
    const { status, message } = await deliveredMessage();

    expect(status).toBe(200);
    expect(message?.subject).toBe("Enquiry from Jane Example");
    expect(message?.to).toEqual(["to@example.com"]);
  });

  it("signs the MailChannels message with this deployment's sender name and address", async () => {
    const savedFetch = globalThis.fetch;
    const sent: unknown[] = [];
    globalThis.fetch = async (url, ...args) => {
      if (url.toString() === EMAIL_API_URL) sent.push(await new Request(url, ...args).json());
      return savedFetch(url, ...args);
    };
    try {
      const res = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: validFormWithToken.toString() }, minimumEnv);
      expect(res.status).toBe(200);
    } finally {
      globalThis.fetch = savedFetch;
    }

    expect(sent.map((message) => (message as { from: unknown }).from)).toEqual([{ email: "from@example.com", name: "Forge Studio" }]);
  });

  it("makes the enquirer the address a reply to the mail reaches", async () => {
    expect((await deliveredMessage()).message?.replyTo).toEqual({ email: "jane@example.com", name: "Jane Example" });
  });

  it("carries every submitted field in the mail's HTML body, each under its label", async () => {
    expect((await deliveredMessage()).message?.html).toBe(
      "<p><strong>Name:</strong> Jane Example</p>" +
        "<p><strong>Email:</strong> jane@example.com</p>" +
        "<p><strong>Phone:</strong> +1 555 012 3456</p>" +
        "<p><strong>Message:</strong></p><p>I would like help building a digital product.</p>",
    );
  });

  it("escapes a hostile name and message in the mail's HTML body", async () => {
    const hostile = new URLSearchParams(validFormWithToken);
    hostile.set("name", "<script>alert(1)</script>");
    hostile.set("message", "<img src=x onerror=alert(1)> and more text here");
    expect((await deliveredMessage(hostile)).message?.html).toBe(
      "<p><strong>Name:</strong> &lt;script&gt;alert(1)&lt;/script&gt;</p>" +
        "<p><strong>Email:</strong> jane@example.com</p>" +
        "<p><strong>Phone:</strong> +1 555 012 3456</p>" +
        "<p><strong>Message:</strong></p><p>&lt;img src=x onerror=alert(1)&gt; and more text here</p>",
    );
  });
});

describe("POST /api/contact — the htmx-only, CSRF-token and origin guards", () => {
  it("returns 403 when HX-Request header is absent", async () => {
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", Origin: SITE_ORIGIN }, body: validForm.toString() },
      minimumEnv,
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
        body: validForm.toString(),
      },
      minimumEnv,
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
  });

  it("returns 403 when X-CSRF-Token header is absent", async () => {
    const headers = { ...HTMX_HEADERS, Origin: SITE_ORIGIN, "CF-Connecting-IP": CALLER_IP };
    const response = await app.request("/api/contact", { method: "POST", headers, body: validForm.toString() }, minimumEnv);

    expect(response.status).toBe(403);
    expect(await response.text()).toBe(refusedPanel(REFUSED));
  });

  it("returns 403 when X-CSRF-Token is forged (invalid value)", async () => {
    const response = await app.request(
      "/api/contact",
      {
        method: "POST",
        headers: { ...HTMX_HEADERS, "X-CSRF-Token": "invalid-forged-token", Origin: SITE_ORIGIN, "CF-Connecting-IP": CALLER_IP },
        body: validForm.toString(),
      },
      minimumEnv,
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe(refusedPanel(REFUSED));
  });

  it("returns 403 when Origin is not in the allow-list", async () => {
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...HTMX_HEADERS, "X-CSRF-Token": _csrfToken, Origin: "https://evil.com" }, body: validForm.toString() },
      minimumEnv,
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe(refusedPanel(REFUSED));
  });

  it("returns 403 when the request carries neither Origin nor Sec-Fetch-Site", async () => {
    const headers = { ...HTMX_HEADERS, "X-CSRF-Token": _csrfToken, "CF-Connecting-IP": CALLER_IP };
    const response = await app.request("/api/contact", { method: "POST", headers, body: validForm.toString() }, minimumEnv);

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
      minimumEnv,
    );

    expect(response.status).toBe(415);
    expect(await response.text()).toBe("Unsupported Media Type");
  });

  it("returns 415 for a request with no body", async () => {
    const response = await app.request("/api/contact", { method: "POST", headers: { "HX-Request": "true", Origin: SITE_ORIGIN } }, minimumEnv);

    expect(response.status).toBe(415);
  });
});

describe("POST /api/contact — the form body cap", () => {
  function formOfBytes(bytes: number, fields: Record<string, string> = {}): string {
    const form = new URLSearchParams({ ...Object.fromEntries(validFormWithToken), ...fields, message: "" });
    form.set("message", "a".repeat(bytes - form.toString().length));
    return form.toString();
  }

  const TOO_LARGE_HTML =
    '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone-fg:var(--color-destructive-foreground)] [--tone-soft-border:var(--color-status-danger-border)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-text:var(--color-destructive-text)] [--tone:var(--color-destructive)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="The submitted form is too large. Please reduce its size and try again."><p>The submitted form is too large. Please reduce its size and try again.</p></div>';

  it("refuses a body one byte over the cap with 413 and the too-large fragment, under a header token", async () => {
    const body = formOfBytes(FORM_MAX_BYTES_DEFAULT + 1);
    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body }, minimumEnv);

    expect(body.length).toBe(FORM_MAX_BYTES_DEFAULT + 1);
    expect(response.status).toBe(413);
    expect(await response.text()).toBe(TOO_LARGE_HTML);
  });

  it("admits a body of exactly the cap to validation, which refuses the overlong message with 422", async () => {
    const body = formOfBytes(FORM_MAX_BYTES_DEFAULT);
    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body }, minimumEnv);

    expect(body.length).toBe(FORM_MAX_BYTES_DEFAULT);
    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("message"));
  });

  it("refuses a body one byte over the cap with 413 at the CSRF guard into the result panel, when the token rides in the body", async () => {
    const { "X-CSRF-Token": _header, ...headers } = postHeaders();
    const body = formOfBytes(FORM_MAX_BYTES_DEFAULT + 1, { [CSRF_FIELD_DEFAULT]: _csrfToken });
    const response = await app.request("/api/contact", { method: "POST", headers, body }, minimumEnv);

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
    const response = await app.request("/api/contact", { method: "POST", headers, body }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("phone"));
  });

  it("accepts an email of exactly 254 characters (maximum)", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: `${"a".repeat(242)}@example.com`,
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("rejects an email of 255 characters (above maximum)", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: `${"a".repeat(243)}@example.com`,
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("email"));
  });

  it("accepts an apostrophe in the local part, which the HTML living standard admits", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "o'brien@example.com",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("rejects a single-label domain, which no reply could be delivered to", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      // warden-allow apps-testing-origin-spelling — an email address with a single-label domain, not an origin
      email: "ada@localhost",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("name"));
  });
});

describe("POST /api/contact — XSS payloads", () => {
  it("accepts a submission with XSS chars in the name and returns the success fragment", async () => {
    const body = new URLSearchParams({
      name: "<script>alert(1)</script>",
      email: "jane@example.com",
      phone: "",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("name"));
  });
});

describe("POST /api/contact — Turnstile verification", () => {
  const makeRequest = (body: URLSearchParams) =>
    buildRequest("/api/contact", { baseUrl: SITE_ORIGIN, method: "POST", headers: HTMX_HEADERS, body: body.toString() });

  it("refuses with a guard-anonymous 422 when the cf-turnstile-response token is missing", async () => {
    const c = createTestContext<AppEnv, AppConfig>(makeRequest(validForm), { env: createTestEnv(CONFIG_ENV), config: baseTestConfig });
    const response = await createContactAction()(c);

    expect(response.status).toBe(422);
  });

  it("refuses with 422 when Turnstile verification fails", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ success: false }));

    const body = new URLSearchParams(validForm);
    body.set("cf-turnstile-response", "bad-token");

    try {
      const c = createTestContext<AppEnv, AppConfig>(makeRequest(body), { env: createTestEnv(CONFIG_ENV), config: baseTestConfig });
      const response = await createContactAction()(c);

      expect(response.status).toBe(422);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("renders a guard refusal byte-identical to a validation refusal", async () => {
    const c = createTestContext<AppEnv, AppConfig>(makeRequest(validForm), { env: createTestEnv(CONFIG_ENV), config: baseTestConfig });
    const response = await createContactAction()(c);

    // `name` is the schema's first declared field — the guard names it whatever actually failed.
    expect(await response.text()).toBe(refusal("name"));
  });

  it("refuses a token solved for another form's action with the uniform 422 refusal", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      // warden-allow apps-code-review-substring-markup — a request URL, not markup
      if (url.toString().includes("challenges.cloudflare.com")) {
        return new Response(JSON.stringify({ success: true, hostname: "example.com", action: "auth-signin" }));
      }
      return new Response(null, { status: 202 });
    };

    const body = new URLSearchParams(validForm);
    body.set("cf-turnstile-response", "valid-token");

    try {
      const c = createTestContext<AppEnv, AppConfig>(makeRequest(body), { env: createTestEnv(CONFIG_ENV), config: baseTestConfig });
      const response = await createContactAction()(c);

      expect(response.status).toBe(422);
      expect(await response.text()).toBe(refusal("name"));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("proceeds to success when Turnstile verification passes", async () => {
    const body = new URLSearchParams(validForm);
    body.set("cf-turnstile-response", "valid-token");

    const response = await submitWith(createRecordingMailTransport(), body);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });
});

describe("POST /api/contact — Cloudflare's Turnstile testing secret", () => {
  const TESTING_ENV = createTestEnv({ ...minimumEnv, TURNSTILE_SECRET_KEY: TURNSTILE_TEST_KEYS.secret.pass });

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
        { method: "POST", headers: postHeaders(), body: validFormWithToken.toString() },
        TESTING_ENV,
      );

      expect(response.status).toBe(500);
      // warden-allow apps-code-review-substring-markup — membership in an array of requested URLs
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
      { method: "POST", headers: { ...postHeaders(), "CF-Connecting-IP": "1.2.3.4" }, body: validFormWithToken.toString() },
      limiterEnv(await createSpentLimiter("1.2.3.4")),
    );

    expect(response.status).toBe(429);
    expect(await response.text()).toBe(refusedPanel(LIMITED));
  });

  it("admits the window's limit of messages from one address and refuses the next", async () => {
    const env = createTestEnv({ ...minimumEnv, RATE_LIMITER: createFakeRateLimit({ ...RATELIMITS.RATE_LIMITER, now: () => 0 }) });
    const statuses: number[] = [];
    for (let sent = 0; sent < RATELIMITS.RATE_LIMITER.limit + 1; sent++) {
      const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: validFormWithToken.toString() }, env);
      statuses.push(response.status);
    }

    expect(statuses).toEqual([...Array<number>(RATELIMITS.RATE_LIMITER.limit).fill(200), 429]);
  });

  it("returns 503 when the RATE_LIMITER binding is absent on the production entry", async () => {
    const { RATE_LIMITER: _limiter, ...env } = minimumEnv;

    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: postHeaders(), body: validFormWithToken.toString() },
      createTestEnv(env),
    );

    expect(response.status).toBe(503);
    expect(await response.text()).toBe(refusedPanel(UNAVAILABLE));
  });
});

const REFUSED = "We could not accept this message. Please reload the page and try again.";
const LIMITED = "Too many messages from here. Please wait a moment and try again.";
const UNAVAILABLE = "Something went wrong. Please try again or contact us directly.";

function limiterEnv(RATE_LIMITER: unknown): AppEnv {
  return createTestEnv({ ...minimumEnv, RATE_LIMITER });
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
      { method: "POST", headers: { ...postHeaders(), ...FOREIGN }, body: validFormWithToken.toString() },
      minimumEnv,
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
      { method: "POST", headers: postHeaders(), body: validFormWithToken.toString() },
      limiterEnv(await createSpentLimiter(CALLER_IP)),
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
    const { RATE_LIMITER: _limiter, ...env } = minimumEnv;
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: postHeaders(), body: validFormWithToken.toString() },
      createTestEnv(env),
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
    const limiter = createAdmittingLimiter();
    const { "CF-Connecting-IP": _ip, ...headers } = postHeaders();
    const response = await app.request("/api/contact", { method: "POST", headers, body: validFormWithToken.toString() }, limiterEnv(limiter));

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
      { method: "POST", headers: { ...postHeaders(), "X-CSRF-Token": "invalid-forged-token" }, body: validFormWithToken.toString() },
      minimumEnv,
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
    const limiter = await createSpentLimiter(CALLER_IP);
    const { "X-CSRF-Token": _token, ...headers } = postHeaders();
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...headers, ...FOREIGN }, body: validFormWithToken.toString() },
      limiterEnv(limiter),
    );

    expect(response.status).toBe(403);
    expect(await response.text()).toBe(refusedPanel(REFUSED));
    expect(limiter.keys).toEqual([]);
  });

  it("refuses a same-origin token-less post the limiter has no budget for with 429, before the CSRF check", async () => {
    const limiter = await createSpentLimiter(CALLER_IP);
    const { "X-CSRF-Token": _token, ...headers } = postHeaders();
    const response = await app.request("/api/contact", { method: "POST", headers, body: validFormWithToken.toString() }, limiterEnv(limiter));

    expect(response.status).toBe(429);
    expect(await response.text()).toBe(refusedPanel(LIMITED));
    expect(limiter.keys).toEqual([CALLER_IP]);
  });

  it("refuses a same-origin token-less post the limiter admits with 403 at the CSRF check, having drawn on the caller's budget", async () => {
    const limiter = createAdmittingLimiter();
    const { "X-CSRF-Token": _token, ...headers } = postHeaders();
    const response = await app.request("/api/contact", { method: "POST", headers, body: validFormWithToken.toString() }, limiterEnv(limiter));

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
    const limiter = createAdmittingLimiter();
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...postHeaders(), ...FOREIGN, "content-type": "application/json" }, body: "{}" },
      limiterEnv(limiter),
    );

    expect(await refusalOf(response)).toEqual({ status: 415, retarget: null, reswap: null, retryAfter: null, body: "Unsupported Media Type" });
    expect(limiter.keys).toEqual([]);
  });

  it("refuses a foreign post without HX-Request with the plain 403 of the htmx-only check, before the origin check", async () => {
    const { "HX-Request": _hx, ...headers } = postHeaders();
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: { ...headers, ...FOREIGN }, body: validFormWithToken.toString() },
      minimumEnv,
    );

    expect(await refusalOf(response)).toEqual({ status: 403, retarget: null, reswap: null, retryAfter: null, body: "Forbidden" });
  });

  it("admits a same-origin post with a valid token the limiter admits, spending one unit of its budget", async () => {
    const limiter = createAdmittingLimiter();
    const response = await app.request(
      "/api/contact",
      { method: "POST", headers: postHeaders(), body: validFormWithToken.toString() },
      limiterEnv(limiter),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
    expect(limiter.keys).toEqual([CALLER_IP]);
  });
});

describe("POST /api/contact — body-read semantics", () => {
  it("succeeds when the optional phone field is absent entirely", async () => {
    const body = new URLSearchParams({
      name: "Jane Example",
      email: "jane@example.com",
      message: "Valid message content for a digital product project.",
      "cf-turnstile-response": "test-token",
    });

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(EXPECTED_SUCCESS_HTML);
  });

  it("refuses a duplicated email key rather than silently taking either one as the reply-to", async () => {
    const body = new URLSearchParams({ name: "Jane Example", message: "Valid message content for a digital product project." });
    body.append("email", "victim@example.com");
    body.append("email", "attacker@example.com");
    body.set("cf-turnstile-response", "test-token");

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("email"));
  });

  it("refuses an inherited name rather than letting it reach the parsed object", async () => {
    const body = new URLSearchParams(validFormWithToken);
    body.set("__proto__", "polluted");

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(422);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });

  it("refuses an undeclared field", async () => {
    const body = new URLSearchParams(validFormWithToken);
    body.set("role", "admin");

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("role"));
  });
});

describe("contact form — view ↔ schema contract", () => {
  it("renders exactly the fields the schema declares, plus the guard-consumed ones", async () => {
    const res = await app.request("/", {}, minimumEnv);
    const html = await res.text();

    const rendered = [...html.matchAll(/<(?:input|textarea)\b[^>]*\bname="([^"]*)"/g)].map((m) => m[1]);
    const declared = Object.keys(ContactSchema.entries);
    const injected = [CSRF_FIELD_DEFAULT, TURNSTILE_FIELD_DEFAULT];

    // warden-allow apps-code-review-substring-markup — membership in an array of field names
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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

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

    const response = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: body.toString() }, minimumEnv);

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(refusal("phone"));
  });
});

describe("POST /api/contact — email delivery failure", () => {
  for (const failure of ["invalid", "rejected", "unknown"] as const) {
    it(`answers 500 with the error fragment when the send fails as ${failure}`, async () => {
      const mail = createRecordingMailTransport();
      mail.scriptOutcomes(failure);

      const response = await submitWith(mail);

      expect(response.status).toBe(500);
      expect(await response.text()).toBe(EXPECTED_EMAIL_ERROR_HTML);
    });
  }

  it("answers 503 with the error fragment when the provider is unavailable for now", async () => {
    const mail = createRecordingMailTransport();
    mail.scriptOutcomes("unavailable");

    const response = await submitWith(mail);

    expect(response.status).toBe(503);
    expect(await response.text()).toBe(EXPECTED_EMAIL_ERROR_HTML);
  });

  it("answers 500 with the error fragment through the production entry when the email API refuses", async () => {
    const savedFetch = globalThis.fetch;
    globalThis.fetch = async (url, ...args) => {
      if (url.toString() === EMAIL_API_URL) return new Response("Service Unavailable", { status: 503 });
      // warden-allow apps-testing-origin-spelling — the hostname siteverify answers, not an origin
      if (url.toString() === TURNSTILE_URL) return new Response(JSON.stringify({ success: true, hostname: "localhost", action: "contact" }));
      return savedFetch(url, ...args);
    };
    try {
      const res = await app.request("/api/contact", { method: "POST", headers: postHeaders(), body: validFormWithToken.toString() }, minimumEnv);

      expect(res.status).toBe(500);
      expect(await res.text()).toBe(EXPECTED_EMAIL_ERROR_HTML);
    } finally {
      globalThis.fetch = savedFetch;
    }
  });

  const REJECTION = `no such mailbox: ${validFormWithToken.get("email")}`;

  async function capturedDelivery(provider: () => Response, expectStatus: number): Promise<{ stored: string[]; streamed: string[] }> {
    const kv = createFakeKV();
    const capture = captureLogs();
    const logger = createLogger("test", { channels: [capture.channel, createKvLogChannel(kv)] });
    const fetchProvider: MailFetch = async () => provider();
    const mail = createMailChannelsTransport({ ...baseTestConfig.email, senderName: "Forge Studio" }, { logger, fetch: fetchProvider });

    const response = await submitWith(mail, validFormWithToken, logger);
    expect(response.status).toBe(expectStatus);

    const stored = await Promise.all((await kv.list()).keys.map(async (entry) => (await kv.get(entry.name, { type: "text" })) ?? ""));
    return { stored, streamed: capture.records.map((record) => JSON.stringify(record)) };
  }

  const rejectedDelivery = () => capturedDelivery(() => new Response(REJECTION, { status: 503 }), 500);
  const acceptedDelivery = () => capturedDelivery(() => new Response(null, { status: 202 }), 200);

  it("keeps the rejected provider body out of the KV log store (BOUNDARIES §4a)", async () => {
    const { stored } = await rejectedDelivery();

    expect(stored.length).toBeGreaterThan(0);
    // warden-allow apps-code-review-substring-markup — log lines, not markup
    expect(stored.join("\n")).not.toContain(REJECTION);
    // warden-allow apps-code-review-substring-markup — log lines, not markup
    expect(stored.some((record) => record.includes("mail.send.failed"))).toBe(true);
  });

  it("keeps it out of a channel beside the KV store too (BOUNDARIES §4a)", async () => {
    const { streamed } = await rejectedDelivery();

    // warden-allow apps-code-review-substring-markup — log lines, not markup
    expect(streamed.join("\n")).not.toContain(REJECTION);
    // warden-allow apps-code-review-substring-markup — log lines, not markup
    expect(streamed.some((line) => line.includes("mail.send.failed"))).toBe(true);
  });

  it("puts none of the submitted name, phone or message on either channel (BOUNDARIES §4a)", async () => {
    const refused = await rejectedDelivery();
    const accepted = await acceptedDelivery();

    const everything = [...refused.stored, ...refused.streamed, ...accepted.stored, ...accepted.streamed].join("\n");
    for (const field of ["name", "phone", "message"] as const) {
      // warden-allow apps-code-review-substring-markup — log lines, not markup
      expect(everything).not.toContain(validFormWithToken.get(field));
    }
  });
});
