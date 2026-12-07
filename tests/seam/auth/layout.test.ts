import { describe, expect, it } from "bun:test";

import { readAttribute, readAttributes, findElement, createFakeAuthD1, readInnerMarkup, findTag } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { app } from "../app";
import { createMinimumEnv } from "../bindings";
import { anonymousSession, signedInSession } from "./session";

const MINIMUM_ENV = createMinimumEnv();

const NOINDEX = '<meta name="robots" content="noindex">';

async function getHomeHtml(): Promise<string> {
  return (await app.request("/", {}, MINIMUM_ENV)).text();
}

/** The anchor pointing at `href`, as its slot, its role and the text it shows. */
function linkAt(html: string, href: string): { slot: string; role: string; label: string } | null {
  const element = findElement(html, "a", `href="${href}"`);
  if (element === "") return null;
  return { slot: readAttribute(element, "data-slot"), role: readAttribute(element, "role"), label: readInnerMarkup(element) };
}

const USER_ID = "01890a5d-ac96-774b-bcce-b302099a8057";
const USER_EMAIL = "ada@example.com";

/** The bar without the collapsed disclosure twins, innermost first, so each entry is read once in its desktop order. */
function withoutDisclosures(nav: string): string {
  const innermost = /<details[^>]*data-slot="navbar-disclosure"[^>]*>(?:(?!<details)[\s\S])*?<\/details>/g;
  let rest = nav;
  while (innermost.test(rest)) rest = rest.replace(innermost, "");
  return rest;
}

function navEnv(admin = false): AppEnv {
  const db = createFakeAuthD1([{ id: USER_ID, email: USER_EMAIL, isAdmin: admin, factors: [] }]);
  return { ...createMinimumEnv(), DB: db } as unknown as AppEnv;
}

/** The home page as this visitor is served it, which is where the shared navbar renders. */
async function homeFor(cookie?: string, admin = false): Promise<string> {
  const env = navEnv(admin);
  const session =
    cookie === undefined ? undefined : await (cookie === "anonymous" ? anonymousSession(env, USER_EMAIL) : signedInSession(env, USER_ID));
  const headers: Record<string, string> = session === undefined ? {} : { cookie: session.cookie };
  const res = await app.request("/", { headers }, env);
  expect(res.status).toBe(200);
  return res.text();
}

// `hidden` and not absence: forge stamps the attribute server-side for a flash-free first paint and
// re-applies it from the same tokens on the client, so the item is in the markup either way.
/** Whether the nav item pointing at `href` is hidden from this render's viewer. */
function itemHidden(html: string, href: string): boolean {
  const tag = findTag(html, `href="${href}"`);
  if (tag === "") throw new Error(`nav item for ${href} is not in the rendered page at all`);
  return "hidden" in readAttributes(tag);
}

/** The sign-out form's open tag, which an anonymous render must not carry at all. */
function signoutForm(html: string): string {
  return findTag(html, 'action="/auth/signout"');
}

/** The sign-out form's hidden token field. */
function csrfField(html: string): string {
  return findTag(html, 'name="_csrf"');
}

/** The signed part of a forge CSRF token, `kid|path|subject|issued-at ms|nonce`, as text. */
function csrfPayload(token: string): string {
  return atob((token.split(".")[0] ?? "").replaceAll("-", "+").replaceAll("_", "/"));
}

describe("Layout — the auth slice's page descriptor", () => {
  // The mount writes the title and the `noindex`; this app never restates either.
  it("renders forge's sign-in page descriptor through the shell", async () => {
    // The auth group rate-limits its reads, keyed on the caller's address, so both have to be present.
    const env = { ...MINIMUM_ENV, RATE_LIMITER: { limit: async () => ({ success: true }) } } as unknown as AppEnv;
    const res = await app.request("/auth/signin", { headers: { "CF-Connecting-IP": "203.0.113.1" } }, env);
    const text = await res.text();
    expect(findElement(text, "title")).toBe("<title>Sign in — Forge Studio</title>");
    expect(findElement(text, "meta", 'name="robots"')).toBe(NOINDEX);
    expect(findElement(text, "link", 'rel="canonical"')).toBe("");
  });
});

describe("Layout — the Account menu", () => {
  it("hands the navbar scope an anonymous visitor's filter", async () => {
    // `class` is dropped: it holds the bar's pin classes, which are the Navbar's own placement and not this app's.
    expect(readAttributes(await getHomeHtml(), 'data-scope="navbar"')).toEqual({
      "data-scope": "navbar",
      "data-island-state": "{&quot;filters&quot;:[&quot;anonymous&quot;]}",
    });
  });

  it('renders the "Account" trigger label, which is not the toggle\'s accessible name', async () => {
    const nav = findElement(await getHomeHtml(), "nav", 'aria-label="Primary"');
    const entries = [...nav.matchAll(/data-slot="(menu-trigger|navbar-link)"[^>]*>\s*(?:<span>)?([^<]*)/g)].map(([, slot, label]) => ({
      slot,
      label,
    }));

    expect(entries.filter((entry) => entry.label === "Account")).toEqual([{ slot: "menu-trigger", label: "Account" }]);
    expect(nav).not.toContain('aria-label="Account"');
  });

  it("nests Sign in and Sign up as menu items inside the Account popover", async () => {
    const text = await getHomeHtml();

    expect([linkAt(text, "/auth/signin"), linkAt(text, "/auth/signup")]).toEqual([
      { slot: "menu-link-item", role: "menuitem", label: "Sign in" },
      { slot: "menu-link-item", role: "menuitem", label: "Sign up" },
    ]);
  });
});

// Drop either the filters or the slots prop and the nav still renders — showing every visitor the
// administrative destinations — which is why these are driven through `Layout` and not `renderAuthNav`.
describe("Layout — the navbar an identity decides", () => {
  it("offers an anonymous visitor the ways in, and hides the ways on", async () => {
    const html = await homeFor();

    expect(itemHidden(html, "/auth/signin")).toBe(false);
    expect(itemHidden(html, "/auth/signup")).toBe(false);
    expect(itemHidden(html, "/account")).toBe(true);
    expect(itemHidden(html, "/admin/users")).toBe(true);
  });

  it("renders no sign-out form for an anonymous visitor, who has nothing to sign out of", async () => {
    expect(signoutForm(await homeFor())).toBe("");
  });

  it("renders no sign-out form for a session that exists but names nobody", async () => {
    expect(signoutForm(await homeFor("anonymous"))).toBe("");
  });

  it("offers a signed-in member their account and hides the ways in", async () => {
    const html = await homeFor("signedIn");

    expect(itemHidden(html, "/auth/signin")).toBe(true);
    expect(itemHidden(html, "/auth/signup")).toBe(true);
    expect(itemHidden(html, "/account")).toBe(false);
  });

  // An ordinary member offered the users list would be linked to a 403, so the item carries the
  // admin token rather than the signed-in one.
  it("hides the administrative destination from an ordinary member", async () => {
    expect(itemHidden(await homeFor("signedIn"), "/admin/users")).toBe(true);
  });

  it("offers an administrator both their account and the users list", async () => {
    const html = await homeFor("signedIn", true);

    expect(itemHidden(html, "/account")).toBe(false);
    expect(itemHidden(html, "/admin/users")).toBe(false);
  });

  it("closes the bar with the Account menu, which follows every other entry", async () => {
    const nav = withoutDisclosures(findElement(await homeFor(), "nav", 'aria-label="Primary"'));
    const entries = [...nav.matchAll(/data-slot="(menu-trigger|navbar-link)"[^>]*>\s*(?:<span>)?([^<]*)/g)].map(([, slot, label]) => ({
      slot,
      label,
    }));

    expect(entries.at(-1)).toEqual({ slot: "menu-trigger", label: "Account" });
  });

  it("gives a signed-in member a sign-out form that posts to the sign-out path under a token bound to their session", async () => {
    const env = navEnv();
    const session = await signedInSession(env, USER_ID);
    const html = await (await app.request("/", { headers: { cookie: session.cookie } }, env)).text();
    const form = signoutForm(html);
    const bound = new RegExp(`^[^|]+\\|/auth/signout\\|${session.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\|\\d{13}\\|[0-9a-f]{32}$`);

    expect(readAttribute(form, "action")).toBe("/auth/signout");
    expect(readAttribute(form, "method")).toBe("post");
    expect(readAttribute(csrfField(html), "name")).toBe("_csrf");
    expect(csrfPayload(readAttribute(csrfField(html), "value"))).toMatch(bound);
  });
});
