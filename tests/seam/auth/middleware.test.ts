import { describe, expect, it } from "bun:test";

import { AUTH_FRESH_STEP_UP_MS, AUTH_THEME_LINK_SCOPE } from "@y-core/forge/auth";
import { createFakeRateLimit, findElement, findTag, issueTestCsrfToken, readAttribute, readInnerMarkup } from "@y-core/forge/testing";

import { RATELIMITS } from "../../../src/app/env.schema";
import { APP_KEY } from "../../env";
import { SITE_ORIGIN } from "../bindings";
import { ACCOUNT_URL } from "./host";
import { createAuthEnv, createVisitor } from "./visitor";

const BACKUPS_PATH = "/admin/backups";
const SIGNIN_REDIRECT = "/auth/signin?next=%2Fadmin%2Fbackups";

async function signedIn(role: string, overrides: Record<string, unknown> = {}) {
  const { env, issuer } = createAuthEnv(undefined, overrides);
  issuer.state.role = role;
  const visitor = createVisitor(env);
  await visitor.signIn();
  const signedInAt = issuer.calls.length;
  return { visitor, issuer, callsSince: () => issuer.calls.slice(signedInAt) };
}

describe("GET /admin/backups — who is admitted", () => {
  it("sends an anonymous visitor to sign in, returning to the page, without asking the auth host", async () => {
    const { env, issuer } = createAuthEnv();
    const res = await createVisitor(env).send(BACKUPS_PATH);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(SIGNIN_REDIRECT);
    expect(issuer.calls).toEqual([]);
  });

  it("admits a visitor whose grant on this client is admin", async () => {
    const { visitor } = await signedIn("admin");
    const res = await visitor.send(BACKUPS_PATH);

    expect(res.status).toBe(200);
    expect(findElement(await res.text(), "title")).toBe("<title>Backups — Forge Studio</title>");
  });

  it("answers a signed-in member with the administrators-only page and 403, linking to their account", async () => {
    const { visitor } = await signedIn("member");
    const res = await visitor.send(BACKUPS_PATH);
    const html = await res.text();
    const link = findElement(html, "a", 'data-ref="admin-forbidden-account"');

    expect(res.status).toBe(403);
    expect(findElement(html, "title")).toBe("<title>Administrators only — Forge Studio</title>");
    expect(readInnerMarkup(findElement(html, "h1"))).toBe("Administrators only");
    expect([readAttribute(link, "href"), readInnerMarkup(link)]).toEqual([ACCOUNT_URL, "Go to your account"]);
    expect(findElement(html, "tr", 'data-ref="backup-row"')).toBe("");
  });

  it("carries the security headers on the administrators-only refusal", async () => {
    const { visitor } = await signedIn("member");
    const res = await visitor.send(BACKUPS_PATH);

    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("refuses a role the auth host withdrew on the next request, since every request resolves live", async () => {
    const { visitor, issuer } = await signedIn("admin");
    expect((await visitor.send(BACKUPS_PATH)).status).toBe(200);
    issuer.state.role = "member";

    expect((await visitor.send(BACKUPS_PATH)).status).toBe(403);
  });

  it("sends a visitor whose child session the auth host no longer holds to sign in again", async () => {
    const { visitor, issuer } = await signedIn("admin");
    issuer.sessions.clear();
    const res = await visitor.send(BACKUPS_PATH);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(SIGNIN_REDIRECT);
  });

  it("answers the outage page and 503 when the auth host cannot resolve the session, admitting no one", async () => {
    const { visitor, issuer } = await signedIn("admin");
    issuer.state.faults.resolve = "unavailable";
    const res = await visitor.send(BACKUPS_PATH);
    const html = await res.text();
    const link = findElement(html, "a", 'data-ref="auth-unavailable-home"');

    expect(res.status).toBe(503);
    expect(findElement(html, "title")).toBe("<title>Sign-in is unavailable — Forge Studio</title>");
    expect([readAttribute(link, "href"), readInnerMarkup(link)]).toEqual(["/", "Go to the home page"]);
    expect(findElement(html, "tr", 'data-ref="backup-row"')).toBe("");
  });
});

describe("the admin pages' fresh step-up", () => {
  async function postAs(stepUpAgeMs: number, headers: Record<string, string> = {}): Promise<Response> {
    const { visitor, issuer } = await signedIn("admin");
    const navToken = await visitor.signOutToken();
    const subject = atob((navToken.split(".")[0] ?? "").replaceAll("-", "+").replaceAll("_", "/")).split("|")[2] ?? "";
    const _csrf = await issueTestCsrfToken(APP_KEY, BACKUPS_PATH, { subject });
    issuer.state.stepUpAt = Date.now() - stepUpAgeMs;
    return visitor.send(BACKUPS_PATH, {
      method: "POST",
      headers: { Origin: SITE_ORIGIN, "content-type": "application/x-www-form-urlencoded", ...headers },
      body: new URLSearchParams({ _csrf }).toString(),
    });
  }

  it("answers a mutation from an administrator whose step-up is older than the window with the Confirm it's you page and 403", async () => {
    const res = await postAs(AUTH_FRESH_STEP_UP_MS + 1_000);
    const html = await res.text();

    expect(res.status).toBe(403);
    expect(res.headers.get("location")).toBeNull();
    expect(findElement(html, "title")).toBe("<title>Confirm it&#39;s you — Forge Studio</title>");
    expect(readAttribute(findTag(html, 'name="robots"'), "content")).toBe("noindex");
    expect(readInnerMarkup(findElement(html, "h1"))).toBe("Confirm it&#39;s you");
  });

  it("links its Confirm it's you button to the full-page step-up returning to the admin page, carrying the theme-link scope", async () => {
    const html = await (await postAs(AUTH_FRESH_STEP_UP_MS + 1_000)).text();
    const link = findElement(html, "a", 'data-ref="auth-step-up"');

    expect([readAttribute(link, "href"), readInnerMarkup(link)]).toEqual(["/auth/step-up?next=%2Fadmin%2Fbackups", "Confirm it&#39;s you"]);
    expect(readAttribute(link, "data-scope")).toBe(AUTH_THEME_LINK_SCOPE);
  });

  it("answers a stale-stepped htmx mutation with 204 and an HX-Redirect to the step-up, returning to the page it was sent from", async () => {
    const res = await postAs(AUTH_FRESH_STEP_UP_MS + 1_000, { "HX-Request": "true", "HX-Current-URL": `${SITE_ORIGIN}${BACKUPS_PATH}` });

    expect(res.status).toBe(204);
    expect(res.headers.get("hx-redirect")).toBe("/auth/step-up?next=%2Fadmin%2Fbackups");
    expect(await res.text()).toBe("");
  });

  it("lets a mutation from an administrator who stepped up inside the window past the guard, to the page's own 404", async () => {
    const res = await postAs(0);

    expect(res.status).toBe(404);
  });

  it("still shows a stale-stepped administrator the read-only backups list, since the guard holds only a mutation", async () => {
    const { visitor, issuer } = await signedIn("admin");
    issuer.state.stepUpAt = Date.now() - AUTH_FRESH_STEP_UP_MS - 1_000;

    expect((await visitor.send(BACKUPS_PATH)).status).toBe(200);
  });
});

describe("the navbar identity on unguarded pages", () => {
  it("resolves a signed-in visitor's session on a page that renders the navbar", async () => {
    const { visitor, callsSince } = await signedIn("member");
    await visitor.send("/");

    expect(callsSince().map((call) => call.method)).toEqual(["resolve"]);
  });

  it("asks the auth host nothing on an /api route, which renders no navbar", async () => {
    const { visitor, callsSince } = await signedIn("member");
    const res = await visitor.send("/api/health");

    expect(res.status).toBe(200);
    expect(callsSince()).toEqual([]);
  });

  it("answers the outage page and 503 on an unguarded page when the auth host cannot resolve a signed-in session", async () => {
    const { visitor, issuer } = await signedIn("member");
    issuer.state.faults.resolve = "unavailable";
    const res = await visitor.send("/");

    expect(res.status).toBe(503);
    expect(findElement(await res.text(), "title")).toBe("<title>Sign-in is unavailable — Forge Studio</title>");
  });

  it("serves an anonymous visitor's unguarded page while the auth host is down, asking it nothing", async () => {
    const { env, issuer } = createAuthEnv();
    issuer.state.faults.resolve = "unavailable";
    const res = await createVisitor(env).send("/");

    expect(res.status).toBe(200);
    expect(issuer.calls).toEqual([]);
  });
});

describe("GET /admin/backups — the console rate limit", () => {
  function recordingLimiter(success = true) {
    const keys: string[] = [];
    return { keys, RATE_LIMITER: { limit: async ({ key }: { key: string }) => (keys.push(key), { success }) } };
  }

  it("answers 503 to a request carrying no CF-Connecting-IP, and never asks the limiter", async () => {
    const { keys, RATE_LIMITER } = recordingLimiter();
    const { env } = createAuthEnv(undefined, { RATE_LIMITER });
    const res = await createVisitor(env).send(BACKUPS_PATH, { headers: { "CF-Connecting-IP": "" } });

    expect(res.status).toBe(503);
    expect(keys).toEqual([]);
  });

  it("keys the page's budget by caller address and path, apart from the sign-in's", async () => {
    const { keys, RATE_LIMITER } = recordingLimiter();
    const { env } = createAuthEnv(undefined, { RATE_LIMITER });
    await createVisitor(env).send(BACKUPS_PATH);

    expect(keys).toEqual(["203.0.113.7:/admin/backups"]);
  });

  it("answers 429 once the limiter refuses the caller, before the sign-in redirect", async () => {
    const { RATE_LIMITER } = recordingLimiter(false);
    const { env } = createAuthEnv(undefined, { RATE_LIMITER });
    const res = await createVisitor(env).send(BACKUPS_PATH);

    expect(res.status).toBe(429);
    expect(res.headers.get("location")).toBeNull();
  });
});

describe("the relying routes' own budget", () => {
  it("lets three sign-in round trips from one address within a window reach the admin page", async () => {
    // One fixed instant, so every trip falls in one window.
    const RATE_LIMITER = createFakeRateLimit({ ...RATELIMITS.RATE_LIMITER, now: () => 0 });
    const AUTH_RATE_LIMITER = createFakeRateLimit({ ...RATELIMITS.AUTH_RATE_LIMITER, now: () => 0 });
    const { env, issuer } = createAuthEnv(undefined, { RATE_LIMITER, AUTH_RATE_LIMITER });
    issuer.state.role = "admin";
    const statuses: number[] = [];
    for (let trip = 0; trip < 3; trip++) {
      const visitor = createVisitor(env);
      await visitor.signIn("/auth/signin", { code: `c0de-${trip}` });
      statuses.push((await visitor.send(BACKUPS_PATH)).status);
    }

    expect(statuses).toEqual([200, 200, 200]);
    expect([...new Set(RATE_LIMITER.keys)]).toEqual(["203.0.113.7:/admin/backups"]);
    expect(AUTH_RATE_LIMITER.keys).toEqual(Array<string>(6).fill("203.0.113.7"));
  });
});
