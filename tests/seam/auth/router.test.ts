import { describe, expect, it } from "bun:test";

import { AUTH_FRESH_STEP_UP_MS } from "@y-core/forge/auth";
import type { AuthBackChannelBinding } from "@y-core/forge/auth/relying";
import { createFakeRateLimit, findTag, readAttribute, readAttributes } from "@y-core/forge/testing";

import { RATELIMITS } from "../../../src/app/env.schema";
import type { AppEnv } from "../../../src/app/types";
import { CONFIG_ENV } from "../../env";
import { app } from "../app";
import { SITE_ORIGIN } from "../bindings";
import { ACCOUNT_URL, ISSUER, createAuthHost } from "./host";
import { VISITOR_IP, createAuthEnv, createVisitor } from "./visitor";

const CLIENT = { clientId: CONFIG_ENV.AUTH_CLIENT_ID, clientSecret: CONFIG_ENV.AUTH_CLIENT_SECRET };
const BASE64URL_SHA256 = /^[A-Za-z0-9_-]{43}$/;

function authorizeQuery(location: string | null): Record<string, string> {
  const url = new URL(location ?? "");
  expect(`${url.origin}${url.pathname}`).toBe(`${ISSUER}/authorize`);
  return Object.fromEntries(url.searchParams);
}

async function s256(verifier: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...digest))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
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
    const { AUTH_RATE_LIMITER: _limiter, ...env } = createAuthEnv().env as unknown as Record<string, unknown>;
    const res = await createVisitor(env as unknown as AppEnv).send("/auth/signin");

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
    const { env } = createAuthEnv(undefined, { AUTH_RATE_LIMITER: { limit: async () => ({ success: false }) } });
    const res = await createVisitor(env).send("/auth/signin");

    expect(res.status).toBe(429);
    expect(res.headers.get("location")).toBeNull();
  });
});

describe("GET /auth/signin/popup and /auth/step-up", () => {
  it("sends a popup sign-in to the same /authorize, with this client and its callback", async () => {
    const { env } = createAuthEnv();
    const res = await createVisitor(env).send("/auth/signin/popup");
    const query = authorizeQuery(res.headers.get("location"));

    expect(res.status).toBe(302);
    expect([query.client_id, query.redirect_uri, query.code_challenge_method]).toEqual([CLIENT.clientId, `${SITE_ORIGIN}/auth/callback`, "S256"]);
  });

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
    expect(await s256(redeemed[0]?.codeVerifier ?? "")).toBe(query.code_challenge ?? "");
    expect(redeemed[0]?.redirectUri).toBe(`${SITE_ORIGIN}/auth/callback`);
  });

  it("refuses a callback whose state this browser never started with 400, before the code is spent", async () => {
    const { visitor, issuer } = signedInEnv();
    const res = await visitor.signIn("/auth/signin", { state: "not-the-state-this-browser-holds" });

    expect(res.status).toBe(400);
    expect(await res.text()).toBe("Bad Request");
    expect(issuer.calls).toEqual([]);
  });

  it("refuses a callback naming another issuer with 400, before the code is spent", async () => {
    const { visitor, issuer } = signedInEnv();
    const res = await visitor.signIn("/auth/signin", { iss: "https://elsewhere.example.test" });

    expect(res.status).toBe(400);
    expect(await res.text()).toBe("Bad Request");
    expect(issuer.calls).toEqual([]);
  });

  it("answers 400 to a code the auth host refuses as spent, leaving the visitor signed out", async () => {
    const { visitor, issuer } = signedInEnv();
    issuer.state.faults.token = "invalid_grant";
    const res = await visitor.signIn();

    expect(res.status).toBe(400);
    expect(await res.text()).toBe("Bad Request");
    expect(issuer.sessions.size).toBe(0);
  });

  it("answers 503 when the auth host is down, leaving the visitor signed out", async () => {
    const { visitor, issuer } = signedInEnv();
    issuer.state.faults.token = "unavailable";
    const res = await visitor.signIn();

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
    expect((await visitor.send("/admin/backups")).headers.get("location")).toBe("/auth/signin?next=%2Fadmin%2Fbackups");
  });

  it("answers 503 when the auth host refuses this client's secret", async () => {
    const { visitor, issuer } = signedInEnv();
    issuer.state.faults.token = "invalid_client";

    expect((await visitor.signIn()).status).toBe(503);
  });
});

describe("POST /auth/signout", () => {
  it("revokes this app's child session and sends the browser on to the auth host's sign-out, returning to SITE_ORIGIN's home", async () => {
    const { visitor, issuer } = signedInEnv();
    await visitor.signIn();
    const _csrf = await visitor.signOutToken();
    const before = issuer.calls.length;
    const res = await visitor.signOut({ _csrf });
    const target = new URL(res.headers.get("location") ?? "");

    expect(res.status).toBe(303);
    expect(`${target.origin}${target.pathname}`).toBe(`${ISSUER}/signout`);
    expect(Object.fromEntries(target.searchParams)).toEqual({ client_id: CLIENT.clientId, post_logout_redirect_uri: `${SITE_ORIGIN}/` });
    expect(issuer.calls.slice(before).map((call) => call.method)).toEqual(["resolve", "revoke"]);
    expect(issuer.sessions.size).toBe(0);
  });

  it("draws on the sign-in routes' budget, so a spent contact budget does not hold a visitor signed in", async () => {
    const AUTH_RATE_LIMITER = createFakeRateLimit(RATELIMITS.AUTH_RATE_LIMITER);
    const { env, issuer } = createAuthEnv(undefined, { RATE_LIMITER: { limit: async () => ({ success: false }) }, AUTH_RATE_LIMITER });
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

    expect(
      csp
        .split(";")
        .map((directive) => directive.trim())
        .find((directive) => directive.startsWith("form-action")),
    ).toBe(`form-action 'self' ${ISSUER}`);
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
    expect(issuer.calls.map((call) => call.method)).not.toContain("revoke");
    expect(issuer.sessions.size).toBe(1);
  });

  it("answers 503 and keeps the session when the auth host cannot revoke the child", async () => {
    const { visitor, issuer } = signedInEnv("admin");
    await visitor.signIn();
    const _csrf = await visitor.signOutToken();
    issuer.state.faults.revoke = "unavailable";
    const res = await visitor.signOut({ _csrf });

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
    expect((await visitor.send("/admin/backups")).status).toBe(200);
  });
});

describe("the Account menu an identity decides", () => {
  function itemHidden(html: string, href: string): boolean {
    const tag = findTag(html, `href="${href}"`);
    if (tag === "") throw new Error(`nav item for ${href} is not in the rendered page at all`);
    return "hidden" in readAttributes(tag);
  }

  function accountLink(html: string): string {
    return readAttribute(findTag(html, 'data-ref="account"'), "href");
  }

  function signoutForm(html: string): string {
    return findTag(html, 'action="/auth/signout"');
  }

  async function homeAs(role: "anonymous" | "member" | "admin"): Promise<string> {
    const { visitor } = signedInEnv(role === "admin" ? "admin" : "member");
    if (role !== "anonymous") await visitor.signIn();
    const res = await visitor.send("/");
    expect(res.status).toBe(200);
    return res.text();
  }

  it("offers an anonymous visitor Sign in, and hides their account and the backups", async () => {
    const html = await homeAs("anonymous");

    expect([itemHidden(html, "/auth/signin"), itemHidden(html, "/admin/backups")]).toEqual([false, true]);
    expect([findTag(html, 'data-ref="account"'), signoutForm(html)]).toEqual(["", ""]);
  });

  it("offers a signed-in member their account on the auth host and a sign-out, and hides Sign in and the backups", async () => {
    const html = await homeAs("member");

    expect([itemHidden(html, "/auth/signin"), itemHidden(html, "/admin/backups")]).toEqual([true, true]);
    expect(accountLink(html)).toBe(ACCOUNT_URL);
    expect([readAttribute(signoutForm(html), "method"), readAttribute(signoutForm(html), "action")]).toEqual(["post", "/auth/signout"]);
  });

  it("offers an administrator the backups beside their account", async () => {
    const html = await homeAs("admin");

    expect([itemHidden(html, "/auth/signin"), itemHidden(html, "/admin/backups")]).toEqual([true, false]);
    expect(accountLink(html)).toBe(ACCOUNT_URL);
  });
});
