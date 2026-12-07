import { describe, expect, it } from "bun:test";

import { AUTH_SESSION_MAX_MS } from "@y-core/forge/auth";
import { AUTH_ROUTE_GROUPS } from "@y-core/forge/auth/web";
import type { AuthRouteMaps } from "@y-core/forge/auth/web";
import type { Refusal } from "@y-core/forge/context";
import { Route } from "@y-core/forge/router";
import { buildRequest, createTestContext, createQuietChannel } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { authSessionGuard, createAuthApproval } from "../../../src/auth/app/auth";
import { authGuardGroups, createAuthMiddleware } from "../../../src/auth/app/middleware";
import { adminForbiddenController } from "../../../src/auth/controllers/forbidden";
import { authGuardedRoutes } from "../../../src/auth/router";
import { createConsoleNotifier } from "../../../src/auth/services/auth.notify";
import { CONFIG_ENV } from "../../env";

const SITE_ORIGIN = "https://example.com";

const ENV = { SITE_ORIGIN, ...CONFIG_ENV } as unknown as AppEnv;

const ADMIN_PAGE = "the administrators-only page";

/** Stands in for the slice's forbidden page, so a case can tell it from any other 403. */
const renderAdminPage = () => new Response(ADMIN_PAGE, { status: 403 });

function contribution() {
  return createAuthMiddleware(createAuthApproval(authGuardedRoutes.approval), renderAdminPage, authGuardedRoutes, () =>
    createConsoleNotifier([createQuietChannel()]),
  );
}

// Here rather than in the seam suite: the app's session guard runs first and mints a session for
// every visitor, so no request through the app is refused for carrying none.
/** What the auth contribution's group guarding `path` answers `refusal` with on a `method` request, `undefined` where it declines. */
async function hookOn(path: string, refusal: Refusal, method = "POST"): Promise<Response | undefined> {
  const onRefuse = contribution().guards?.find((group) => group.paths.includes(path))?.onRefuse;
  if (!onRefuse) throw new Error(`no auth group refuses on ${path}`);
  const c = createTestContext<AppEnv>(buildRequest(path, { baseUrl: SITE_ORIGIN, method }), { env: ENV });
  return (await onRefuse(c as never, refusal)) ?? undefined;
}

/** What the group guarding `path` answers `refusal` with, failing where it declines. */
async function refusedOn(path: string, refusal: Refusal, method = "POST"): Promise<Response> {
  const res = await hookOn(path, refusal, method);
  if (!res) throw new Error(`the auth group on ${path} declined ${refusal.guard}`);
  return res;
}

async function answerOf(res: Response) {
  return { status: res.status, location: res.headers.get("location"), body: await res.text() };
}

const MISSING_TOKEN: Refusal = { guard: "csrf", status: 403, reason: "missing-token" };

describe("the auth contribution's refusal hook on its HTML groups", () => {
  for (const path of ["/admin/users", "/admin/users/:id", "/admin/backups"]) {
    it(`answers a require-admin refusal on ${path} with the slice's administrators-only page`, async () => {
      expect(await answerOf(await refusedOn(path, { guard: "admin", status: 403 }, "GET"))).toEqual({
        status: 403,
        location: null,
        body: ADMIN_PAGE,
      });
    });
  }

  it("sends a sign-out POST refused for its token to the sign-out confirmation page", async () => {
    expect(await answerOf(await refusedOn("/auth/signout", MISSING_TOKEN))).toEqual({ status: 303, location: "/auth/signout", body: "" });
  });

  // Declined rather than answered: forge's group then gives its own plain 403, 429 or 503, which
  // `tests/seam/auth/router.test.ts` reads through the app.
  const DECLINED: readonly [string, string, Refusal, string?][] = [
    ["a sign-out carrying no session", "/auth/signout", { guard: "csrf", status: 403, reason: "unbound-subject" }],
    ["a sign-in POST refused for its token", "/auth/signin", MISSING_TOKEN],
    ["a sign-out posted from another origin", "/auth/signout", { guard: "origin", status: 403, reason: "cross-site" }],
    ["a spent budget", "/auth/signin", { guard: "rate-limit", status: 429 }],
    ["an absent limiter", "/account/sessions", { guard: "rate-limit", status: 503, reason: "binding-absent" }, "GET"],
  ];
  for (const [label, path, refusal, method] of DECLINED) {
    it(`declines ${label}, leaving forge's plain answer`, async () => {
      expect(await hookOn(path, refusal, method)).toBeUndefined();
    });
  }

  it("answers a require-admin refusal on the email-change confirmation with the administrators-only page, the one hook every auth group shares", async () => {
    expect(await answerOf(await refusedOn("/auth/email-change/confirm", { guard: "admin", status: 403 }))).toEqual({
      status: 403,
      location: null,
      body: ADMIN_PAGE,
    });
  });
});

describe("the auth contribution's refusal hook on its JSON ceremony groups", () => {
  for (const path of ["/auth/verify/passkey/begin", "/auth/enrol/passkey/register/begin", "/account/passkeys/register/begin"]) {
    it(`answers a spent budget on ${path} as problem+json naming only the status`, async () => {
      const res = await refusedOn(path, { guard: "rate-limit", status: 429 });

      expect(res.status).toBe(429);
      expect(res.headers.get("content-type")).toBe("application/problem+json; charset=utf-8");
      expect(await res.json()).toEqual({ type: "about:blank", title: "Too Many Requests", status: 429 });
    });
  }
});

describe("the auth contribution's session requirement", () => {
  it("asks the chain for a session cookie lasting at least forge's absolute auth session lifetime", () => {
    expect(contribution().sessionMaxAgeAtLeastMs).toBe(AUTH_SESSION_MAX_MS);
  });

  it("contributes a session cookie that outlives it", () => {
    expect((authSessionGuard.maxAge ?? 0) * 1000).toBeGreaterThanOrEqual(AUTH_SESSION_MAX_MS);
  });
});

describe("the auth contribution's navbar identity", () => {
  it("declares /api/* outside the identity global, where the route audit can read it", () => {
    expect(contribution().globals?.filter((entry) => typeof entry !== "function")).toEqual([
      { middleware: expect.any(Function), exclude: ["/api/*"] },
    ]);
  });
});

describe("authGuardGroups' rate limits", () => {
  const emittedGroups = () => authGuardGroups(createAuthApproval(authGuardedRoutes.approval), adminForbiddenController, authGuardedRoutes).guards;

  it("carries a limit on every group it emits", () => {
    expect(emittedGroups().filter((group) => group.rateLimit === undefined)).toEqual([]);
  });

  /** Every route map under `maps` holding a route of its own, by dotted path, with the patterns of those routes. */
  function routedMaps(maps: AuthRouteMaps): Map<string, string[]> {
    const found = new Map<string, string[]>();
    const walk = (map: object, path: string[]) => {
      const values = Object.values(map) as unknown[];
      const leaves = values.filter((value): value is Route => value instanceof Route);
      if (leaves.length > 0) found.set(path.join("."), [...new Set(leaves.map((leaf) => leaf.pattern.source))]);
      for (const [key, value] of Object.entries(map)) if (!(value instanceof Route)) walk(value as object, [...path, key]);
    };
    for (const [builder, map] of Object.entries(maps)) if (map !== undefined) walk(map as object, [builder]);
    return found;
  }

  /** The dotted names of the routed groups among `names` whose emitted stack carries no rate limit, or is not emitted at all. */
  function unlimited(names: readonly string[]): string[] {
    const groups = emittedGroups();
    const routed = routedMaps(authGuardedRoutes.groups);
    return names.filter((name) => {
      const paths = routed.get(name) ?? [];
      const group = groups.find((candidate) => candidate.paths.length === paths.length && paths.every((path) => candidate.paths.includes(path)));
      return group?.rateLimit === undefined;
    });
  }

  /** The emitted group guarding exactly the routes of the route map at dotted `name`. */
  function emittedGroup(name: string) {
    const paths = routedMaps(authGuardedRoutes.groups).get(name) ?? [];
    return emittedGroups().find((candidate) => candidate.paths.length === paths.length && paths.every((path) => candidate.paths.includes(path)));
  }

  it("limits the account passkey ceremony by the account group's own limit, keyed as its parent keys a page", () => {
    const parent = emittedGroup("account")?.rateLimit;

    expect(parent).toBeDefined();
    expect(emittedGroup("account.passkeyCeremony")?.rateLimit).toBe(parent);
  });

  it("leaves no route map this app adds beside forge's groups without a rate limit", () => {
    const forgeNames = new Set(AUTH_ROUTE_GROUPS.map((group) => group.path.join(".")));
    const appGroups = [...routedMaps(authGuardedRoutes.groups).keys()].filter((name) => !forgeNames.has(name));

    expect(appGroups).not.toEqual([]);
    expect(unlimited(appGroups)).toEqual([]);
  });
});
