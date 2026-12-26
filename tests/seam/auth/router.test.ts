import { describe, expect, it } from "bun:test";

import { assets } from "@assets";
import { AUTH_FRESH_STEP_UP_MS, AUTH_THEME_LINK_SCOPE, derivePkceChallenge } from "@y-core/forge/auth";
import type { AuthBackChannelBinding } from "@y-core/forge/auth/relying";
import { ok } from "@y-core/forge/result";
import {
  createFakeRateLimit,
  findElement,
  findElements,
  findTag,
  findTags,
  readAttribute,
  readAttributeValues,
  readAttributes,
  readInnerMarkup,
} from "@y-core/forge/testing";

import { RATELIMITS } from "../../../src/app/env.schema";
import { CONFIG_ENV, FORM_ACTION_ORIGINS, createTestEnv } from "../../env";
import { createSpentLimiter } from "../../limiter";
import { app } from "../app";
import { SITE_ORIGIN } from "../bindings";
import { accountUrl, ISSUER, createAuthHost } from "./host";
import { VISITOR_IP, createAuthEnv, createVisitor } from "./visitor";

const CLIENT = { clientId: CONFIG_ENV.AUTH_CLIENT_ID, clientSecret: CONFIG_ENV.AUTH_CLIENT_SECRET };
const BASE64URL_SHA256 = /^[A-Za-z0-9_-]{43}$/;

function authorizeQuery(location: string | null): Record<string, string> {
  const url = new URL(location ?? "");
  expect(`${url.origin}${url.pathname}`).toBe(`${ISSUER}/authorize`);
  return Object.fromEntries(url.searchParams);
}

function signedInEnv(role = "member") {
  const auth = createAuthEnv();
  auth.issuer.state.role = role;
  return { ...auth, visitor: createVisitor(auth.env) };
}

describe("GET /auth/signin", () => {
  it("sends the browser to the auth host's /authorize with this client, its callback and an S256 PKCE challenge, uncached", async () => {
    const { env } = createAuthEnv();
    const res = await createVisitor(env).send("/auth/signin");
    const query = authorizeQuery(res.headers.get("location"));

    expect(res.status).toBe(302);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect({ ...query, state: "S", code_challenge: "C" }).toEqual({
      client_id: CLIENT.clientId,
      redirect_uri: `${SITE_ORIGIN}/auth/callback`,
      state: "S",
      code_challenge: "C",
      code_challenge_method: "S256",
    });
    // warden-allow apps-code-review-substring-markup — a random challenge in a query string, matched by its shape
    expect(query.code_challenge).toMatch(BASE64URL_SHA256);
  });

  it("builds the callback URI on SITE_ORIGIN, never on the host the request reached", async () => {
    const { env } = createAuthEnv();
    const res = await app.request(
      "http://starter.internal:8787/auth/signin",
      { redirect: "manual", headers: { "CF-Connecting-IP": VISITOR_IP } },
      env,
    );

    expect(authorizeQuery(res.headers.get("location")).redirect_uri).toBe(`${SITE_ORIGIN}/auth/callback`);
  });

  it("hands the auth host a fresh state and challenge on each sign-in", async () => {
    const { env } = createAuthEnv();
    const first = authorizeQuery((await createVisitor(env).send("/auth/signin")).headers.get("location"));
    const second = authorizeQuery((await createVisitor(env).send("/auth/signin")).headers.get("location"));

    expect(second.state).not.toBe(first.state);
    expect(second.code_challenge).not.toBe(first.code_challenge);
  });

  it("answers 503 to a sign-in carrying no CF-Connecting-IP, and never asks the limiter", async () => {
    const AUTH_RATE_LIMITER = createFakeRateLimit(RATELIMITS.AUTH_RATE_LIMITER);
    const { env } = createAuthEnv(undefined, { AUTH_RATE_LIMITER });
    const res = await createVisitor(env).send("/auth/signin", { headers: { "CF-Connecting-IP": "" } });

    expect(res.status).toBe(503);
    expect(AUTH_RATE_LIMITER.keys).toEqual([]);
  });

  it("answers 503 to a sign-in when the AUTH_RATE_LIMITER binding is absent, sending no one to the auth host", async () => {
    const { AUTH_RATE_LIMITER: _limiter, ...env } = createAuthEnv().env;
    const res = await createVisitor(createTestEnv(env)).send("/auth/signin");

    expect({ status: res.status, body: await res.text() }).toEqual({ status: 503, body: "Service Unavailable" });
    expect(res.headers.get("location")).toBeNull();
  });

  it("keys the sign-in's budget by the caller's address alone", async () => {
    const AUTH_RATE_LIMITER = createFakeRateLimit(RATELIMITS.AUTH_RATE_LIMITER);
    const { env } = createAuthEnv(undefined, { AUTH_RATE_LIMITER });
    await createVisitor(env).send("/auth/signin");

    expect(AUTH_RATE_LIMITER.keys).toEqual(["203.0.113.7"]);
  });

  it("answers 429 once the limiter refuses the caller, before sending anyone to the auth host", async () => {
    const { env } = createAuthEnv(undefined, { AUTH_RATE_LIMITER: await createSpentLimiter(VISITOR_IP) });
    const res = await createVisitor(env).send("/auth/signin");

    expect(res.status).toBe(429);
    expect(res.headers.get("location")).toBeNull();
  });
});

describe("GET /auth/step-up", () => {
  it("asks the auth host for a step-up no older than the window the admin guard holds, in seconds", async () => {
    const { env } = createAuthEnv();
    const res = await createVisitor(env).send("/auth/step-up");
    const query = authorizeQuery(res.headers.get("location"));

    expect(res.status).toBe(302);
    expect(query.max_age).toBe(String(AUTH_FRESH_STEP_UP_MS / 1000));
  });
});

describe("GET /auth/callback — the round trip", () => {
  it("redeems the code under this client's credentials and lands on the page the sign-in started from, signed in", async () => {
    const { visitor, issuer } = signedInEnv();
    const res = await visitor.signIn("/auth/signin?next=%2Fshowcase");

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/showcase");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(issuer.calls.map((call) => [call.method, call.input.clientId, call.input.clientSecret])).toEqual([
      ["token", CLIENT.clientId, CLIENT.clientSecret],
    ]);
    expect(issuer.sessions.size).toBe(1);
    expect(readAttributes(await (await visitor.send("/")).text(), 'data-scope="navbar"')["data-island-state"]).toBe(
      "{&quot;filters&quot;:[&quot;signedIn&quot;]}",
    );
  });

  it("redeems with the verifier whose S256 digest is the challenge /authorize was handed, and the same callback URI", async () => {
    const issuer = createAuthHost();
    const redeemed: { codeVerifier: string; redirectUri: string }[] = [];
    const binding: AuthBackChannelBinding = {
      ...issuer.binding,
      token: (input) => (redeemed.push({ codeVerifier: input.codeVerifier, redirectUri: input.redirectUri }), issuer.binding.token(input)),
    };
    const visitor = createVisitor(createAuthEnv(issuer, { AUTH: binding }).env);
    const query = authorizeQuery((await visitor.send("/auth/signin")).headers.get("location"));
    await visitor.send(`/auth/callback?${new URLSearchParams({ code: "c0de", state: query.state ?? "", iss: ISSUER })}`);

    expect(redeemed).toHaveLength(1);
    expect(await derivePkceChallenge(redeemed[0]?.codeVerifier ?? "")).toBe(query.code_challenge ?? "");
    expect(redeemed[0]?.redirectUri).toBe(`${SITE_ORIGIN}/auth/callback`);
  });

  it("refuses a callback whose state this browser never started with 400, before the code is spent", async () => {
    const { visitor, issuer } = signedInEnv();
    const res = await visitor.signIn("/auth/signin", { state: "not-the-state-this-browser-holds" });

    expect(res.status).toBe(400);
    expect(readInnerMarkup(findElement(await res.text(), "h1"))).toBe("Sign-in didn&#39;t finish");
    expect(issuer.calls).toEqual([]);
  });

  it("refuses a callback naming another issuer with 400, before the code is spent", async () => {
    const { visitor, issuer } = signedInEnv();
    const res = await visitor.signIn("/auth/signin", { iss: "https://elsewhere.example.test" });

    expect(res.status).toBe(400);
    expect(readInnerMarkup(findElement(await res.text(), "h1"))).toBe("Sign-in didn&#39;t finish");
    expect(issuer.calls).toEqual([]);
  });

  it("answers 400 to a code the auth host refuses as spent, leaving the visitor signed out", async () => {
    const { visitor, issuer } = signedInEnv();
    issuer.state.faults.token = "invalid_grant";
    const res = await visitor.signIn();

    expect(res.status).toBe(400);
    expect(readInnerMarkup(findElement(await res.text(), "h1"))).toBe("Sign-in didn&#39;t finish");
    expect(issuer.sessions.size).toBe(0);
  });

  it("answers 503 when the auth host is down, leaving the visitor signed out", async () => {
    const { visitor, issuer } = signedInEnv();
    issuer.state.faults.token = "unavailable";
    const res = await visitor.signIn();

    expect(res.status).toBe(503);
    expect(readInnerMarkup(findElement(await res.text(), "h1"))).toBe("Sign-in is unavailable");
    expect((await visitor.send("/admin/backups")).headers.get("location")).toBe("/auth/signin?next=%2Fadmin%2Fbackups");
  });

  it("renders forge's failure page through this app's shell, its stylesheet and theme, with forge's <main> the page's only one", async () => {
    const { visitor, issuer } = signedInEnv();
    issuer.state.faults.token = "invalid_grant";
    const html = await (await visitor.signIn()).text();

    expect(findElements(html, "main").map((main) => [readAttribute(main, "id"), readAttribute(main, "data-slot")])).toEqual([
      ["auth-signin-failure", "auth-layout"],
    ]);
    expect(findTag(html, 'id="main-content"')).toBe('<div id="main-content" class="flex min-h-0 flex-1 flex-col">');
    expect(readAttribute(html, "href", 'rel="stylesheet"')).toBe(assets.path("css/main.css"));
    expect(findTags(html, 'data-scope="theme"')).toHaveLength(1);
    expect(findElement(html, "title")).toBe("<title>Sign-in didn&#39;t finish — Forge Studio</title>");
  });

  it("answers 503 when the auth host refuses this client's secret", async () => {
    const { visitor, issuer } = signedInEnv();
    issuer.state.faults.token = "invalid_client";

    expect((await visitor.signIn()).status).toBe(503);
  });
});

describe("POST /auth/signout", () => {
  async function signedInWithToken(role = "member") {
    const signed = signedInEnv(role);
    await signed.visitor.signIn();
    const _csrf = await signed.visitor.signOutToken();
    return { ...signed, _csrf, before: signed.issuer.calls.length };
  }

  function postSignOut(visitor: ReturnType<typeof createVisitor>, _csrf: string, headers: Record<string, string> = {}) {
    return visitor.send("/auth/signout", {
      method: "POST",
      headers: { Origin: SITE_ORIGIN, "content-type": "application/x-www-form-urlencoded", ...headers },
      body: new URLSearchParams({ _csrf }).toString(),
    });
  }

  it("revokes the parent session over the back channel and answers an htmx request with a refresh in place", async () => {
    const { visitor, issuer, _csrf, before } = await signedInWithToken();
    const res = await postSignOut(visitor, _csrf, { "HX-Request": "true" });
    const revokes = issuer.calls.slice(before).filter((call) => call.method === "revoke");

    expect(res.status).toBe(204);
    expect(res.headers.get("hx-refresh")).toBe("true");
    expect(res.headers.get("location")).toBeNull();
    expect(revokes.map((call) => [call.input.clientId, call.input.scope])).toEqual([[CLIENT.clientId, "parent"]]);
    expect(issuer.sessions.size).toBe(0);
  });

  it("answers a plain form with a 303 back to the same-origin page it was posted from, never to the auth host", async () => {
    const { visitor, issuer, _csrf, before } = await signedInWithToken();
    const res = await postSignOut(visitor, _csrf, { Referer: `${SITE_ORIGIN}/showcase?tab=a` });

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/showcase?tab=a");
    expect(issuer.calls.slice(before).map((call) => [call.method, "scope" in call.input ? call.input.scope : undefined])).toEqual([
      ["resolve", undefined],
      ["revoke", "parent"],
    ]);
    expect(issuer.sessions.size).toBe(0);
  });

  it("lands a plain form whose Referer names another origin on the home page", async () => {
    const { visitor, _csrf } = await signedInWithToken();
    const res = await postSignOut(visitor, _csrf, { Referer: "https://attacker.example/phish" });

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/");
  });

  it("draws on the sign-in routes' budget, so a spent contact budget does not hold a visitor signed in", async () => {
    const AUTH_RATE_LIMITER = createFakeRateLimit(RATELIMITS.AUTH_RATE_LIMITER);
    const { env, issuer } = createAuthEnv(undefined, { RATE_LIMITER: await createSpentLimiter(VISITOR_IP), AUTH_RATE_LIMITER });
    const visitor = createVisitor(env);
    await visitor.signIn();
    const _csrf = await visitor.signOutToken();
    const res = await visitor.signOut({ _csrf });

    expect(res.status).toBe(303);
    expect(AUTH_RATE_LIMITER.keys).toEqual([VISITOR_IP, VISITOR_IP, VISITOR_IP]);
    expect(issuer.sessions.size).toBe(0);
  });

  it("lists the auth host in every page's form-action, so the browser may follow the sign-out there", async () => {
    const { visitor } = signedInEnv();
    const csp = (await visitor.send("/")).headers.get("content-security-policy") ?? "";

    const formAction = csp
      .split(";")
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith("form-action"));

    expect(formAction).toBe(["form-action 'self'", ...FORM_ACTION_ORIGINS].join(" "));
    // warden-allow apps-code-review-substring-markup — membership in an array of origins
    expect(FORM_ACTION_ORIGINS).toContain(ISSUER);
  });

  it("clears the session, so the admin page asks the browser to sign in again", async () => {
    const { visitor } = signedInEnv("admin");
    await visitor.signIn();
    await visitor.signOut({ _csrf: await visitor.signOutToken() });

    const res = await visitor.send("/admin/backups");

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/auth/signin?next=%2Fadmin%2Fbackups");
  });

  it("refuses a sign-out carrying no CSRF token with 403, revoking nothing", async () => {
    const { visitor, issuer } = signedInEnv();
    await visitor.signIn();
    const res = await visitor.signOut({});

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
    // warden-allow apps-code-review-substring-markup — membership in an array of method names
    expect(issuer.calls.map((call) => call.method)).not.toContain("revoke");
    expect(issuer.sessions.size).toBe(1);
  });

  it("refuses a sign-out posted from another origin with 403, valid token and all, revoking nothing", async () => {
    const { visitor, issuer } = signedInEnv();
    await visitor.signIn();
    const _csrf = await visitor.signOutToken();
    const res = await visitor.send("/auth/signout", {
      method: "POST",
      headers: { Origin: "https://attacker.example", "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ _csrf }).toString(),
    });

    expect(res.status).toBe(403);
    // warden-allow apps-code-review-substring-markup — membership in an array of method names
    expect(issuer.calls.map((call) => call.method)).not.toContain("revoke");
    expect(issuer.sessions.size).toBe(1);
  });

  it("sends the browser to the auth host's sign-out and keeps the session when the parent revoke fails", async () => {
    const { visitor, issuer, _csrf } = await signedInWithToken("admin");
    issuer.state.faults.revoke = "unavailable";
    const res = await postSignOut(visitor, _csrf);

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`${ISSUER}/signout`);
    expect(issuer.sessions.size).toBe(1);
    expect((await visitor.send("/admin/backups")).status).toBe(200);
  });

  it("sends the browser to the auth host's sign-out and clears the session when the parent revoke ends nothing", async () => {
    const issuer = createAuthHost();
    issuer.state.role = "admin";
    const binding: AuthBackChannelBinding = { ...issuer.binding, revoke: async () => ok({ revoked: false }) };
    const visitor = createVisitor(createAuthEnv(issuer, { AUTH: binding }).env);
    await visitor.signIn();
    const res = await postSignOut(visitor, await visitor.signOutToken());

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`${ISSUER}/signout`);
    expect((await visitor.send("/admin/backups")).headers.get("location")).toBe("/auth/signin?next=%2Fadmin%2Fbackups");
  });

  it("answers an htmx sign-out whose parent revoke fails with HX-Redirect to the auth host's sign-out", async () => {
    const { visitor, issuer, _csrf } = await signedInWithToken();
    issuer.state.faults.revoke = "unavailable";
    const res = await postSignOut(visitor, _csrf, { "HX-Request": "true" });

    expect(res.status).toBe(204);
    expect(res.headers.get("hx-redirect")).toBe(`${ISSUER}/signout`);
    expect(res.headers.get("location")).toBeNull();
  });

  it("refuses a sign-out posted without a form encoding with 415, revoking nothing", async () => {
    const { visitor, issuer, _csrf, before } = await signedInWithToken();
    const res = await visitor.send("/auth/signout", {
      method: "POST",
      headers: { Origin: SITE_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ _csrf }),
    });

    expect({ status: res.status, body: await res.text() }).toEqual({ status: 415, body: "Unsupported Media Type" });
    // warden-allow apps-code-review-substring-markup — membership in an array of method names
    expect(issuer.calls.slice(before).map((call) => call.method)).not.toContain("revoke");
    expect(issuer.sessions.size).toBe(1);
  });
});

describe("the Account menu an identity decides", () => {
  const PAGE = "/?tab=a";
  const NEXT = encodeURIComponent(PAGE);

  function itemHidden(html: string, href: string): boolean {
    const tag = findTag(html, `href="${href}"`);
    if (tag === "") throw new Error(`nav item for ${href} is not in the rendered page at all`);
    return "hidden" in readAttributes(tag);
  }

  function signoutForm(html: string): string {
    return findTag(html, 'action="/auth/signout"');
  }

  async function pageAs(role: "anonymous" | "member" | "admin", path = PAGE): Promise<string> {
    const { visitor } = signedInEnv(role === "admin" ? "admin" : "member");
    if (role !== "anonymous") await visitor.signIn();
    const res = await visitor.send(path);
    expect(res.status).toBe(200);
    return res.text();
  }

  it("offers an anonymous visitor a sign-in and a sign-up link, each returning to the page being viewed", async () => {
    const html = await pageAs("anonymous");

    expect([...new Set(readAttributeValues(html, "href", `data-scope="${AUTH_THEME_LINK_SCOPE}"`))]).toEqual([
      `/auth/signin?next=${NEXT}`,
      `/auth/signup?next=${NEXT}`,
    ]);
  });

  it("renders each link as a menu link row in the Account menu and as a Button link in the bar, each carrying the theme-link scope", async () => {
    const html = await pageAs("anonymous");
    const links = [...findElements(html, "a", 'data-ref="auth-signin"'), ...findElements(html, "a", 'data-ref="auth-signup"')].map((link) => {
      const { class: _class, ...attributes } = readAttributes(link);
      return { ...attributes, label: readInnerMarkup(link) };
    });
    const row = (ref: string, href: string, label: string) => ({
      role: "menuitem",
      "data-slot": "menu-link-item",
      href,
      "data-ref": ref,
      "data-scope": AUTH_THEME_LINK_SCOPE,
      label,
    });
    const button = (ref: string, href: string, label: string) => ({
      "data-slot": "button",
      href,
      "data-ref": ref,
      "data-scope": AUTH_THEME_LINK_SCOPE,
      label,
    });

    expect(links).toEqual([
      row("auth-signin", `/auth/signin?next=${NEXT}`, "Sign in"),
      button("auth-signin", `/auth/signin?next=${NEXT}`, "Sign in"),
      row("auth-signup", `/auth/signup?next=${NEXT}`, "Sign up"),
      button("auth-signup", `/auth/signup?next=${NEXT}`, "Sign up"),
    ]);
  });

  it("returns a sign-in started on the home page to the home page", async () => {
    const html = await pageAs("anonymous", "/");

    expect(readAttribute(findTag(html, 'data-ref="auth-signin"'), "href")).toBe("/auth/signin?next=%2F");
  });

  it("returns a sign-in or sign-up offered on the not-found page to the home page, never to the missing page", async () => {
    const { visitor } = signedInEnv();
    const res = await visitor.send("/no-such-page");

    expect(res.status).toBe(404);
    expect([...new Set(readAttributeValues(await res.text(), "href", `data-scope="${AUTH_THEME_LINK_SCOPE}"`))]).toEqual([
      "/auth/signin?next=%2F",
      "/auth/signup?next=%2F",
    ]);
  });

  it("returns a sign-in or sign-up offered on a failed callback to the home page, never to the spent callback", async () => {
    const { visitor, issuer } = signedInEnv();
    issuer.state.faults.token = "invalid_grant";
    const html = await (await visitor.signIn("/auth/signin?next=%2Fshowcase")).text();

    expect([...new Set(readAttributeValues(html, "href", `data-scope="${AUTH_THEME_LINK_SCOPE}"`))]).toEqual([
      "/auth/signin?next=%2F",
      "/auth/signup?next=%2F",
    ]);
  });

  it("hides the account, the backups and the sign-out from an anonymous visitor", async () => {
    const html = await pageAs("anonymous");

    expect(findTag(html, 'data-ref="account"')).toBe("");
    expect(itemHidden(html, "/admin/backups")).toBe(true);
    expect(signoutForm(html)).toBe("");
  });

  it("offers a signed-in member their account in a new tab and a sign-out, with no sign-in or sign-up link and no backups", async () => {
    const html = await pageAs("member");
    const account = findTag(html, 'data-ref="account"');

    expect([findTag(html, 'data-ref="auth-signin"'), findTag(html, 'data-ref="auth-signup"')]).toEqual(["", ""]);
    expect(itemHidden(html, "/admin/backups")).toBe(true);
    expect([readAttribute(account, "href"), readAttribute(account, "target"), readAttribute(account, "rel")]).toEqual([
      accountUrl,
      "_blank",
      "noopener",
    ]);
    expect(readAttributeValues(html, "role", 'data-ref="account"')).toEqual(["menuitem"]);
    expect([readAttribute(signoutForm(html), "method"), readAttribute(signoutForm(html), "action")]).toEqual(["post", "/auth/signout"]);
  });

  it("offers an administrator the backups beside their account", async () => {
    const html = await pageAs("admin");

    expect(itemHidden(html, "/admin/backups")).toBe(false);
    expect(readAttribute(findTag(html, 'data-ref="account"'), "href")).toBe(accountUrl);
  });
});
