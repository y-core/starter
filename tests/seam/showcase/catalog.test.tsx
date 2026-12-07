import { describe, expect, it } from "bun:test";

import { CSRF_FIELD_DEFAULT } from "@y-core/forge/form";
import { readAttribute, findElement, readInnerMarkup, issueTestCsrfToken, findTag } from "@y-core/forge/testing";

import { APP_KEY } from "../../env";
import { app } from "../app";
import { createShowcaseEnv } from "./env";

const MINIMUM_ENV = createShowcaseEnv();

const NOINDEX = '<meta name="robots" content="noindex">';
// `aria-live="off"` is the one value that declares no live region, so it is not a marker.
const LIVE = /aria-live="(?!off")[^"]*"|role="(?:status|alert|log)"/g;
const ANNOUNCER = /<div data-slot="announcer"[^>]*>(?:<div [^>]*><\/div>)*<\/div>/;

const liveMarkers = (html: string): string[] => [...html.matchAll(LIVE)].map((match) => match[0]);

const CATALOG_PAGES = [
  {
    path: "/showcase/ui",
    label: "Catalog",
    needs: "Nothing beyond the stylesheet — every section here is server-rendered markup and native behaviour, and works with JavaScript disabled.",
  },
  {
    path: "/showcase/ui/interactive",
    label: "Interactive",
    needs:
      "Import &quot;@y-core/forge/ui/core/client&quot; and call resume() — each section here registers a scope that is inert until you do. Toolbar is the ui/core primitive; the configuration-driven chrome Toolbar is on the Chrome page.",
  },
  {
    path: "/showcase/ui/runtime",
    label: "Runtime",
    needs:
      "This app&#39;s showcase scopes (src/showcase/client/scopes.ts, imported by src/client/main.ts) and a call to resume() — signals drive the bound controls through bindControls, and registerLazyImport() holds the panel module back until its anchor is seen.",
  },
  {
    path: "/showcase/ui/htmx",
    label: "HTMX",
    needs:
      "Import &quot;@y-core/forge/ui/client/htmx&quot; and serve the api.* endpoints src/showcase/routes.ts declares. Flash reads here because its message links the toast demo in the HTMX band.",
  },
  {
    path: "/showcase/ui/turnstile",
    label: "Turnstile",
    needs:
      "Import &quot;@y-core/forge/ui/core/client&quot; and call resume(), plus &quot;@y-core/forge/ui/client/htmx&quot; — the deferred challenge is run from the htmx:confirm seam. The verification panel reaches siteverify only when a secret is configured.",
  },
  {
    path: "/showcase/ui/chrome",
    label: "Chrome",
    needs:
      "Import &quot;@y-core/forge/ui/chrome/client&quot;, call resume(), and supply the NavDefinition and ToolbarDefinition these sections render from.",
  },
];

describe("catalog pages", () => {
  for (const { path, label, needs } of CATALOG_PAGES) {
    describe(path, () => {
      it("answers 200 inside this app's shell, titled after the page and kept out of the index", async () => {
        const res = await app.request(path, {}, MINIMUM_ENV);
        const text = await res.text();

        expect(res.status).toBe(200);
        expect(findElement(text, "title")).toBe(`<title>${label} — Forge Studio</title>`);
        expect(findElement(text, "meta", 'name="robots"')).toBe(NOINDEX);
      });

      it("heads the page with its label and states what it needs beneath", async () => {
        const text = await (await app.request(path, {}, MINIMUM_ENV)).text();
        const heading = findElement(text, "h1");

        expect(readInnerMarkup(heading)).toBe(`UI Component Showcase — ${label}`);
        expect(readInnerMarkup(findElement(text.slice(text.indexOf(heading) + heading.length), "p"))).toBe(needs);
      });

      it("speaks only through the layout's Announcer, one polite region and one assertive", async () => {
        const text = await (await app.request(path, {}, MINIMUM_ENV)).text();
        const pair = ['aria-live="polite"', 'aria-live="assertive"'];

        expect(liveMarkers(text)).toEqual(pair);
        expect(liveMarkers(ANNOUNCER.exec(text)?.[0] ?? "")).toEqual(pair);
      });

      it("leaves the flash container visual, never a live region of its own", async () => {
        const text = await (await app.request(path, {}, MINIMUM_ENV)).text();
        const container = findTag(text, 'id="flash-container"');

        expect(readAttribute(container, "data-slot")).toBe("toast-container");
        expect(liveMarkers(container)).toEqual([]);
      });
    });
  }
});

describe("the Flash band's createFlash action", () => {
  const FLASH_URL = "https://example.com/showcase/ui/api/flash";
  const FORM_POST = { "Content-Type": "application/x-www-form-urlencoded", "Sec-Fetch-Site": "same-origin" };
  const CALLER = { "CF-Connecting-IP": "203.0.113.1" };
  const flashToken = () => issueTestCsrfToken(APP_KEY, new URL(FLASH_URL).pathname);
  const post = async (headers: Record<string, string> = {}) =>
    app.request(
      FLASH_URL,
      { method: "POST", body: "", headers: { ...FORM_POST, ...CALLER, "X-CSRF-Token": await flashToken(), ...headers } },
      MINIMUM_ENV,
    );
  const flashCookies = (res: Response) => res.headers.getSetCookie().filter((header) => header.startsWith("show-flash="));

  it("writes the message onto a signed cookie scoped to the catalog, and redirects to the band", async () => {
    const res = await post();
    expect([res.status, res.headers.get("location")]).toEqual([303, "/showcase/ui/htmx#flash"]);
    const cookie = res.headers.getSetCookie().find((header) => header.startsWith("show-flash=")) ?? "";
    expect(cookie.split("; ").slice(1)).toEqual(["HttpOnly", "Max-Age=60", "Path=/showcase/ui", "SameSite=Lax", "Secure"]);
  });

  it("hands the message to the next page's FlashContainer once, and clears the cookie as it reads", async () => {
    const pair = ((await post()).headers.getSetCookie().find((header) => header.startsWith("show-flash=")) ?? "").split(";")[0] ?? "";
    const res = await app.request("https://example.com/showcase/ui/htmx", { headers: { cookie: pair } }, MINIMUM_ENV);
    const container = findElement(await res.text(), "section", 'id="flash-container"');

    expect(readInnerMarkup(findElement(container, "div", 'data-slot="toast-description"'))).toBe(
      "Written by createFlash before the redirect, read once by this page.",
    );
    expect(readAttribute(container, "data-tone", 'data-slot="toast"')).toBe("success");
    expect(
      res.headers
        .getSetCookie()
        .find((header) => header.startsWith("show-flash="))
        ?.includes("Max-Age=0"),
    ).toBe(true);
  });

  it("refuses a cross-site post before writing any flash", async () => {
    const res = await post({ "Sec-Fetch-Site": "cross-site" });
    expect(res.status).toBe(403);
    expect(flashCookies(res)).toEqual([]);
  });

  // No token, so a content-type guard moved behind the CSRF guard would answer 403 instead.
  it("refuses a token-less JSON body with 415, the shape check running before the CSRF check", async () => {
    const res = await app.request(
      FLASH_URL,
      { method: "POST", body: "{}", headers: { ...FORM_POST, ...CALLER, "Content-Type": "application/json" } },
      MINIMUM_ENV,
    );
    expect([res.status, await res.text(), flashCookies(res)]).toEqual([415, "Unsupported Media Type", []]);
  });

  it("refuses a JSON body with 415 though its token, origin and caller are valid, writing no flash", async () => {
    const res = await app.request(
      FLASH_URL,
      { method: "POST", body: "{}", headers: { ...FORM_POST, ...CALLER, "X-CSRF-Token": await flashToken(), "Content-Type": "application/json" } },
      MINIMUM_ENV,
    );
    expect([res.status, await res.text(), flashCookies(res)]).toEqual([415, "Unsupported Media Type", []]);
  });

  it("answers 503 to a post carrying no CF-Connecting-IP, writing no flash", async () => {
    const res = await app.request(
      FLASH_URL,
      { method: "POST", body: "", headers: { ...FORM_POST, "X-CSRF-Token": await flashToken() } },
      MINIMUM_ENV,
    );
    expect([res.status, await res.text(), flashCookies(res)]).toEqual([503, "Service Unavailable", []]);
  });

  it("refuses a post carrying no CSRF token with 403, writing no flash", async () => {
    const res = await app.request(FLASH_URL, { method: "POST", body: "", headers: { ...FORM_POST, ...CALLER } }, MINIMUM_ENV);
    expect([res.status, flashCookies(res)]).toEqual([403, []]);
  });

  it("accepts the token the HTMX page's flash form carries, sent as the form field", async () => {
    const page = await (await app.request("https://example.com/showcase/ui/htmx", {}, MINIMUM_ENV)).text();
    const token = readAttribute(findElement(page, "form", 'action="/showcase/ui/api/flash"'), "value", `name="${CSRF_FIELD_DEFAULT}"`);

    const res = await app.request(
      FLASH_URL,
      { method: "POST", body: new URLSearchParams({ [CSRF_FIELD_DEFAULT]: token }).toString(), headers: { ...FORM_POST, ...CALLER } },
      MINIMUM_ENV,
    );

    expect([res.status, flashCookies(res).length]).toEqual([303, 1]);
  });
});
