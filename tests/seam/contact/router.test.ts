import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { CSRF_FIELD_DEFAULT } from "@y-core/forge/form";
import { jsx } from "@y-core/forge/render/jsx/jsx-runtime";
import {
  readAttribute,
  readAttributes,
  findElement,
  findElements,
  readInnerMarkup,
  issueTestCsrfToken,
  readCsrfSubject,
  render,
} from "@y-core/forge/testing";
import { TURNSTILE } from "@y-core/forge/ui/contracts";
import { Button } from "@y-core/forge/ui/core";

import { APP_KEY, createTestEnv } from "../../env";
import { createAdmittingLimiter } from "../../limiter";
import { app } from "../app";
import { SITE_ORIGIN, createMinimumEnv } from "../bindings";

const minimumEnv = createTestEnv({ ...createMinimumEnv(), RATE_LIMITER: createAdmittingLimiter() });

const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

const EMAIL_API_URL = "https://api.mailchannels.net/tx/v1/send";
const turnstileUrl = `${TURNSTILE_ORIGIN}/turnstile/v0/siteverify`;

const SUCCESS_HTML =
  '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone-fg:var(--color-success-foreground)] [--tone-soft-border:var(--color-status-success-border)] [--tone-soft-fg:var(--color-status-success-subtle-foreground)] [--tone-soft:var(--color-status-success-subtle)] [--tone-text:var(--color-success-text)] [--tone:var(--color-success)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-success><p>Thanks. We&#39;ll review your note and get back to you soon.</p></div>';

let savedFetch: typeof globalThis.fetch;

beforeAll(() => {
  savedFetch = globalThis.fetch;
  globalThis.fetch = async (url, ...args) => {
    if (url.toString() === EMAIL_API_URL) return new Response(null, { status: 202 });
    // warden-allow apps-testing-origin-spelling — the hostname siteverify answers, not an origin
    if (url.toString() === turnstileUrl) return new Response(JSON.stringify({ success: true, hostname: "localhost", action: "contact" }));
    return savedFetch(url, ...args);
  };
});

afterAll(() => {
  globalThis.fetch = savedFetch;
});

async function homeHtml(): Promise<string> {
  return (await app.request("/", {}, minimumEnv)).text();
}

function anchors(html: string): { markup: string; attrs: Record<string, string>; label: string }[] {
  return findElements(html, "a").map((markup) => ({ markup, attrs: readAttributes(markup), label: readInnerMarkup(markup) }));
}

function submit(token: string): Promise<Response> {
  const body = new URLSearchParams({
    name: "Jane Example",
    email: "jane@example.com",
    message: "I would like help building a digital product.",
    "cf-turnstile-response": "test-token",
  });
  return app.request(
    "/api/contact",
    {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "HX-Request": "true",
        Origin: SITE_ORIGIN,
        "CF-Connecting-IP": "203.0.113.1",
        "X-CSRF-Token": token,
      },
      body: body.toString(),
    },
    minimumEnv,
  );
}

describe("the contact section on GET /", () => {
  it("includes the contact form with hx-post and result target", async () => {
    const text = await homeHtml();
    expect(readAttribute(text, "hx-post", 'data-ref="contact-form"')).toBe("/api/contact");
    expect(readAttribute(text, "hx-target", 'data-ref="contact-form"')).toBe("#contact-result");
    expect(readAttributes(text, 'id="contact-result"')).toEqual({ "data-ref": "contact-result", id: "contact-result" });
  });

  it("renders the Turnstile widget under the action the submit route requires", async () => {
    expect(readAttribute(await homeHtml(), "data-action", `data-ref="${TURNSTILE.widget}"`)).toBe("contact");
  });
});

describe("the contact slice's links", () => {
  it("puts one Contact link to /#contact in the bar", async () => {
    const bar = anchors(await homeHtml()).filter((link) => link.attrs["data-slot"] === "navbar-link" && link.attrs.href === "/#contact");

    expect(bar.map((link) => link.label)).toEqual(["Contact"]);
  });

  it("gives the footer nav exactly one link, Contact to /#contact", async () => {
    const footer = findElement(await homeHtml(), "nav", 'aria-label="Footer"');

    expect(anchors(footer).map((link) => ({ href: link.attrs.href, label: link.label }))).toEqual([{ href: "/#contact", label: "Contact" }]);
  });

  it("gives the hero a primary 'Start a project' and an outline 'Get in touch', both to #contact", async () => {
    const primary = await render(
      jsx(Button as never, { asChild: true, size: "lg", children: jsx("a", { href: "#contact", children: "Start a project" }) }),
    );
    const outline = await render(
      jsx(Button as never, {
        asChild: true,
        size: "lg",
        tone: "neutral",
        appearance: "outline",
        children: jsx("a", { href: "#contact", children: "Get in touch" }),
      }),
    );
    const hero = findElement(await homeHtml(), "section", 'id="home"');

    expect(anchors(hero).map((link) => link.markup)).toEqual([primary, outline]);
  });
});

describe("the contact form's CSRF token, minted on GET / and verified on POST /api/contact", () => {
  it("accepts the token the home page rendered", async () => {
    const token = readAttribute(await homeHtml(), "value", `name="${CSRF_FIELD_DEFAULT}"`);
    const res = await submit(token);

    expect(readCsrfSubject(token)).toBe("");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(SUCCESS_HTML);
  });

  it("refuses a token minted for another path in the form's result panel", async () => {
    const res = await submit(await issueTestCsrfToken(APP_KEY, "/auth/signin"));

    expect([res.status, res.headers.get("hx-retarget")]).toEqual([403, "#contact-result"]);
    expect(await res.text()).toBe(
      '<div data-announce-failure="We could not accept this message. Please reload the page and try again."><div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone-fg:var(--color-destructive-foreground)] [--tone-soft-border:var(--color-status-danger-border)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-text:var(--color-destructive-text)] [--tone:var(--color-destructive)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="We could not accept this message. Please reload the page and try again."><p>We could not accept this message. Please reload the page and try again.</p></div></div>',
    );
  });
});

// The token is what lets the request past the CSRF policy to the router: without it the policy
// refuses the unrouted mutation with 403 before any route is matched.
describe("a wrong method on POST /api/contact", () => {
  for (const method of ["PUT", "DELETE"]) {
    it(`answers a validly tokened ${method} with 404, since the form-shape guard holds only the POST`, async () => {
      const res = await app.request(
        "/api/contact",
        {
          method,
          headers: {
            Origin: SITE_ORIGIN,
            "CF-Connecting-IP": "203.0.113.9",
            "Content-Type": "application/json",
            "X-CSRF-Token": await issueTestCsrfToken(APP_KEY, "/api/contact"),
          },
          body: "{}",
        },
        minimumEnv,
      );

      expect(res.status).toBe(404);
    });
  }
});
