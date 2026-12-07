import { describe, expect, it } from "bun:test";

import { createApp } from "@y-core/forge/app";
import { createFakeAuthD1, mapHandler, issueTestCsrfToken } from "@y-core/forge/testing";

import { configStore, securityHeaders } from "../../../src/app/config";
import { RATELIMITS } from "../../../src/app/env.schema";
import { registerMiddleware } from "../../../src/app/middleware";
import type { AppEnv } from "../../../src/app/types";
import { createAuthApproval } from "../../../src/auth/app/auth";
import { createAuthMiddleware } from "../../../src/auth/app/middleware";
import { adminForbiddenController } from "../../../src/auth/controllers/forbidden";
import { authGuardedRoutes } from "../../../src/auth/router";
import { createConsoleNotifier } from "../../../src/auth/services/auth.notify";
import { createRateLimitMiddleware } from "../../../src/rate-limit/mod";
import { createWorker } from "../../../src/worker";
import { APP_KEY } from "../../env";
import { app, quietChannels } from "../app";
import { SITE_ORIGIN, createMinimumEnv } from "../bindings";
import { anonymousSession } from "./session";

const CALLER_IP = "203.0.113.1";

const OTHER_IP = "198.51.100.7";

const PASSKEYS_PATH = "/account/passkeys";

const SESSIONS_PATH = "/account/sessions";

const CONFIRM_PATH = "/auth/email-change/confirm";

const ADMIN_USERS_PATH = "/admin/users";

const PASSKEY_BEGIN_PATH = "/account/passkeys/register/begin";

const REVOKE_OTHERS_PATH = "/account/sessions/revoke-others";

const SAME_ORIGIN_POST: Record<string, string> = { Origin: SITE_ORIGIN, "Sec-Fetch-Site": "same-origin" };

/** A limiter that records every key it is asked about and answers each with `success`. */
function recordingLimiter(success = true) {
  const keys: string[] = [];
  return {
    keys,
    binding: {
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success };
      },
    },
  };
}

function consoleEnv(limiter: { limit: (options: { key: string }) => Promise<{ success: boolean }> }): AppEnv {
  return { ...createMinimumEnv(), DB: createFakeAuthD1([]), RATE_LIMITER: limiter } as unknown as AppEnv;
}

function visit(path: string, env: AppEnv, headers: Record<string, string> = {}): Promise<Response> {
  return app.request(path, { headers }, env);
}

describe("the account group's rate limit", () => {
  it("answers 503 to an account page request carrying no CF-Connecting-IP, and never asks the limiter", async () => {
    const limiter = recordingLimiter();
    const res = await visit(PASSKEYS_PATH, consoleEnv(limiter.binding));

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
    expect(limiter.keys).toEqual([]);
  });

  it("keys two account pages apart for one caller, by address and route pattern", async () => {
    const limiter = recordingLimiter();
    const env = consoleEnv(limiter.binding);
    const passkeys = await visit(PASSKEYS_PATH, env, { "CF-Connecting-IP": CALLER_IP });
    const sessions = await visit(SESSIONS_PATH, env, { "CF-Connecting-IP": CALLER_IP });

    expect(limiter.keys).toEqual(["203.0.113.1:/account/passkeys", "203.0.113.1:/account/sessions"]);
    expect([passkeys.status, passkeys.headers.get("location")]).toEqual([302, "/auth/signin?next=%2Faccount%2Fpasskeys"]);
    expect([sessions.status, sessions.headers.get("location")]).toEqual([302, "/auth/signin?next=%2Faccount%2Fsessions"]);
  });

  it("keys one account page apart for two callers", async () => {
    const limiter = recordingLimiter();
    const env = consoleEnv(limiter.binding);
    await visit(PASSKEYS_PATH, env, { "CF-Connecting-IP": CALLER_IP });
    await visit(PASSKEYS_PATH, env, { "CF-Connecting-IP": OTHER_IP });

    expect(limiter.keys).toEqual(["203.0.113.1:/account/passkeys", "198.51.100.7:/account/passkeys"]);
  });

  it("refuses an account page the limiter has run out of budget for with 429, before the sign-in guard redirects", async () => {
    const limiter = recordingLimiter(false);
    const res = await visit(PASSKEYS_PATH, consoleEnv(limiter.binding), { "CF-Connecting-IP": CALLER_IP });

    expect(res.status).toBe(429);
    expect(res.headers.get("location")).toBeNull();
    expect(await res.text()).toBe("Too many requests. Please try again later.");
    expect(limiter.keys).toEqual(["203.0.113.1:/account/passkeys"]);
  });
});

describe("the email-change confirmation's rate limit", () => {
  it("keys the confirmation link by the caller's address alone, the budget the sign-in POSTs share", async () => {
    const limiter = recordingLimiter();
    const res = await visit(`${CONFIRM_PATH}?token=not-a-token`, consoleEnv(limiter.binding), { "CF-Connecting-IP": CALLER_IP });

    expect(res.status).toBe(400);
    expect(limiter.keys).toEqual(["203.0.113.1"]);
  });

  it("answers 503 to a confirmation link opened with no CF-Connecting-IP, and never asks the limiter", async () => {
    const limiter = recordingLimiter();
    const res = await visit(`${CONFIRM_PATH}?token=not-a-token`, consoleEnv(limiter.binding));

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
    expect(limiter.keys).toEqual([]);
  });
});

describe("the admin users group's rate limit", () => {
  it("answers 503 to an admin page request carrying no CF-Connecting-IP, and never asks the limiter", async () => {
    const limiter = recordingLimiter();
    const res = await visit(ADMIN_USERS_PATH, consoleEnv(limiter.binding));

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
    expect(limiter.keys).toEqual([]);
  });

  it("keys an admin page by the caller's address and its route pattern, before the sign-in guard redirects", async () => {
    const limiter = recordingLimiter();
    const res = await visit(ADMIN_USERS_PATH, consoleEnv(limiter.binding), { "CF-Connecting-IP": CALLER_IP });

    expect(limiter.keys).toEqual(["203.0.113.1:/admin/users"]);
    expect([res.status, res.headers.get("location")]).toEqual([302, "/auth/signin?next=%2Fadmin%2Fusers"]);
  });

  it("keys two users' admin pages by the one route pattern they share, so walking the ids buys no budget", async () => {
    const limiter = recordingLimiter();
    const env = consoleEnv(limiter.binding);
    await visit(`${ADMIN_USERS_PATH}/1`, env, { "CF-Connecting-IP": CALLER_IP });
    await visit(`${ADMIN_USERS_PATH}/2`, env, { "CF-Connecting-IP": CALLER_IP });

    expect(limiter.keys).toEqual(["203.0.113.1:/admin/users/:id", "203.0.113.1:/admin/users/:id"]);
  });
});

describe("the account passkey ceremony's rate limit", () => {
  it("asks the limiter about a ceremony begin, keyed by the caller's address and its path", async () => {
    const limiter = recordingLimiter();
    const env = consoleEnv(limiter.binding);
    const { cookie, id } = await anonymousSession(env, "visitor@example.com");
    const token = await issueTestCsrfToken(APP_KEY, PASSKEY_BEGIN_PATH, { subject: id });
    await app.request(
      PASSKEY_BEGIN_PATH,
      {
        method: "POST",
        headers: {
          "CF-Connecting-IP": CALLER_IP,
          Origin: SITE_ORIGIN,
          "Sec-Fetch-Site": "same-origin",
          cookie,
          "X-CSRF-Token": token,
          "content-type": "application/json",
        },
        body: "{}",
      },
      env,
    );

    expect(limiter.keys).toEqual(["203.0.113.1:/account/passkeys/register/begin"]);
  });
});

describe("the chain's order on an account mutation", () => {
  async function revokeOthers(env: AppEnv, headers: Record<string, string>): Promise<Response> {
    const { cookie, id } = await anonymousSession(env, "visitor@example.com");
    const token = await issueTestCsrfToken(APP_KEY, "/account/sessions/revoke", { subject: id });
    return app.request(REVOKE_OTHERS_PATH, { method: "POST", headers: { ...SAME_ORIGIN_POST, cookie, "X-CSRF-Token": token, ...headers } }, env);
  }

  it("answers 503 to an account POST carrying no CF-Connecting-IP before the csrf check refuses its token, and never asks the limiter", async () => {
    const limiter = recordingLimiter();
    const res = await revokeOthers(consoleEnv(limiter.binding), {});

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
    expect(limiter.keys).toEqual([]);
  });

  it("asks the limiter about an account POST carrying a token minted for another path, then refuses it with 403", async () => {
    const limiter = recordingLimiter();
    const res = await revokeOthers(consoleEnv(limiter.binding), { "CF-Connecting-IP": CALLER_IP });

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
    expect(limiter.keys).toEqual(["203.0.113.1:/account/sessions/revoke-others"]);
  });

  it("refuses an account POST the limiter has run out of budget for with 429 rather than the csrf refusal of its token", async () => {
    const limiter = recordingLimiter(false);
    const res = await revokeOthers(consoleEnv(limiter.binding), { "CF-Connecting-IP": CALLER_IP });

    expect(res.status).toBe(429);
    expect(await res.text()).toBe("Too many requests. Please try again later.");
    expect(limiter.keys).toEqual(["203.0.113.1:/account/sessions/revoke-others"]);
  });
});

describe("the csrf policies' reach", () => {
  const probeApp = createWorker(securityHeaders, quietChannels);
  mapHandler(probeApp, "POST", "/api/probe", () => new Response("reached"));
  mapHandler(probeApp, "POST", "/account/probe", () => new Response("reached"));

  function postBare(path: string): Promise<Response> {
    return probeApp.request(
      path,
      { method: "POST", headers: { ...SAME_ORIGIN_POST, "CF-Connecting-IP": CALLER_IP } },
      consoleEnv(recordingLimiter().binding),
    );
  }

  it("refuses a token-less POST to an /api route with 403, since the app's one policy covers /api too", async () => {
    const res = await postBare("/api/probe");

    expect(res.status).toBe(403);
  });

  it("refuses the same token-less POST to an /account route with 403, so the probe above can see a policy", async () => {
    const res = await postBare("/account/probe");

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });
});

describe("the auth groups' one shared budget", () => {
  /** A same-origin, token-less POST to `path` from the caller, whose only purpose is to reach the limiter. */
  function spend(path: string, env: AppEnv, contentType: string): Promise<Response> {
    return app.request(
      path,
      { method: "POST", headers: { ...SAME_ORIGIN_POST, "CF-Connecting-IP": CALLER_IP, "content-type": contentType }, body: "{}" },
      env,
    );
  }

  it("keys the sign-in, the passkey step-up ceremony and the passkey enrolment ceremony by the caller's address alone, so one budget spans them", async () => {
    const limiter = recordingLimiter();
    const env = consoleEnv(limiter.binding);
    await spend("/auth/signin", env, "application/x-www-form-urlencoded");
    await spend("/auth/verify/passkey/begin", env, "application/json");
    await spend("/auth/enrol/passkey/register/begin", env, "application/json");

    expect(limiter.keys).toEqual([CALLER_IP, CALLER_IP, CALLER_IP]);
  });

  it("refuses a passkey ceremony begin with a problem+json 429 once that budget is spent", async () => {
    const res = await spend("/auth/verify/passkey/begin", consoleEnv(recordingLimiter(false).binding), "application/json");

    expect(res.status).toBe(429);
    expect(res.headers.get("content-type")).toBe("application/problem+json; charset=utf-8");
    expect(res.headers.get("retry-after")).toBe(String(RATELIMITS.RATE_LIMITER.period));
    expect(await res.json()).toEqual({ type: "about:blank", title: "Too Many Requests", status: 429 });
  });
});

describe("the chain's order on an auth POST", () => {
  it("refuses a foreign sign-in the limiter has no budget for at the origin check, never asking the limiter", async () => {
    const limiter = recordingLimiter(false);
    const res = await app.request(
      "/auth/signin",
      {
        method: "POST",
        headers: {
          Origin: "https://attacker.example",
          "Sec-Fetch-Site": "cross-site",
          "CF-Connecting-IP": CALLER_IP,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: "email=ada%40example.com",
      },
      consoleEnv(limiter.binding),
    );

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
    expect(limiter.keys).toEqual([]);
  });

  it("refuses a same-origin token-less sign-in the limiter has no budget for with 429 and Retry-After, before the CSRF check", async () => {
    const limiter = recordingLimiter(false);
    const res = await app.request(
      "/auth/signin",
      {
        method: "POST",
        headers: { ...SAME_ORIGIN_POST, "CF-Connecting-IP": CALLER_IP, "content-type": "application/x-www-form-urlencoded" },
        body: "email=ada%40example.com",
      },
      consoleEnv(limiter.binding),
    );

    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe(String(RATELIMITS.RATE_LIMITER.period));
    expect(await res.text()).toBe("Too many requests. Please try again later.");
    expect(limiter.keys).toEqual([CALLER_IP]);
  });
});

// The covers ride on forge's guard groups, which the slice's contribution re-wraps by spreading them,
// so this is what shows they still reach the chain's registration check through that re-wrap.
describe("the CSRF policy's cover of the auth routes", () => {
  /** Registers the chain over the auth contribution and the limiter its groups name, under a policy excluding `exclude`. */
  function register(exclude: string[]) {
    const chained = createApp<AppEnv>({ config: configStore });
    const auth = createAuthMiddleware(createAuthApproval(authGuardedRoutes.approval), adminForbiddenController, authGuardedRoutes, (env) =>
      createConsoleNotifier(quietChannels(env)),
    );
    registerMiddleware(chained, securityHeaders, quietChannels, [createRateLimitMiddleware(), auth], [{ exclude }]);
  }

  it("refuses at registration an exclude entry that would skip the sign-out, naming the entry", () => {
    expect(() => register(["/auth/*"])).toThrow("the csrf policy's exclude entry `/auth/*` skips it");
  });

  it("registers under an exclude entry beside the auth routes", () => {
    expect(() => register(["/api/fixture/*"])).not.toThrow();
  });
});
