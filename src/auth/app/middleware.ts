import type { MiddlewareContribution, MiddlewareGlobal } from "@y-core/forge/app";
import type { AuthNotifier } from "@y-core/forge/auth";
import { AUTH_ROUTE_GROUPS, createAuthGuards, requireAuth, requireEnrolment, resolveAuth } from "@y-core/forge/auth/web";
import type { Approval, AuthRouteGroup, AuthRouteMaps, AuthWebPaths } from "@y-core/forge/auth/web";
import type { AppContext, Middleware, RefuseHook } from "@y-core/forge/context";
import { createMethodFilter } from "@y-core/forge/router";
import { requireFormContentType, deriveRouteKeySuffix } from "@y-core/forge/security";
import type { RateLimitOptions } from "@y-core/forge/security";

import { originPolicy } from "../../app/config";
import type { AppEnv } from "../../app/types";
import { rateLimitPolicy } from "../../rate-limit/mod";
import { authServicesGuard, authSessionGuard, createAuthEnrolmentOptions, createAuthIdentityOptions, resolveAuthRequestServices } from "./auth";

// The navbar shows a signed-in visitor different destinations, so the identity is needed on the
// unguarded routes too. `/api/` renders none, and would pay a session-store read for nothing.
/** Establishes the identity for every request that can render the shared navbar. */
export const navIdentityGuard: MiddlewareGlobal = {
  middleware: resolveAuth<AppEnv>({ services: resolveAuthRequestServices }),
  exclude: ["/api/*"],
};

// Dropping `requireEnrolment` would leave a visitor who still owes the mandatory factor sitting on
// a signed-in page, which is a mandatory demand read as an optional one.
/** The identity and enrolment guards this app's own account page carries, as forge's group does. */
function accountGuards(routes: AuthGuardedRoutes): Middleware[] {
  return [
    requireAuth<AppEnv>(createAuthIdentityOptions(routes.paths)),
    requireEnrolment<AppEnv>(createAuthEnrolmentOptions(routes.paths, routes.account)),
  ];
}

// A shared fallback bucket would let one header-less client exhaust every other's budget; forge
// answers a throwing key with 503 (`WORKERS_PLATFORM.md` §3b).
/** The signed-in console's budget, keyed `<ip>:<route pattern>` so one page's limit is not another's. */
export const consoleLimitPolicy: RateLimitOptions<AppEnv> = { ...rateLimitPolicy, keySuffix: deriveRouteKeySuffix };

/** What `require-admin` answers a signed-in non-administrator with, rendered by the slice's composition point. */
export type AdminForbiddenRenderer = (c: AppContext<AppEnv>) => Response | Promise<Response>;

/** What auth's part of the chain guards: forge's route groups, and this slice's own pages by path. */
export interface AuthGuardedRoutes {
  groups: AuthRouteMaps;
  paths: AuthWebPaths;
  approval: string;
  welcome: string;
  account: string;
  emailConfirm: string;
}

/** Forge's group table, plus this app's own admin pages carrying the guards of forge's `admin.users`. */
const AUTH_GUARD_GROUPS: readonly AuthRouteGroup[] = [
  ...AUTH_ROUTE_GROUPS,
  { path: ["admin", "backups"], guards: ["require-auth", "require-enrolment", "require-admin", "require-fresh-step-up"], medium: "html" },
];

// Forge's groups send a stale sign-out to its confirm page themselves, and `undefined` hands every other
// refusal to their plain answer (`UPGRADING.md` §7a).
/** Answers a non-administrator with the forbidden page, and declines every other refusal on the auth pages. */
function authRefusal(renderForbidden: AdminForbiddenRenderer): RefuseHook<AppEnv> {
  return (c, refusal) => (refusal.guard === "admin" ? renderForbidden(c) : undefined);
}

/** The guards for every auth route group, built off forge's own group table and this app's admin pages, and the session lifetime they need. */
export function authGuardGroups(approval: Approval<AppEnv>, onRefuse: RefuseHook<AppEnv>, routes: AuthGuardedRoutes) {
  return createAuthGuards<AppEnv>({
    routes: routes.groups,
    groups: AUTH_GUARD_GROUPS,
    auth: createAuthIdentityOptions(routes.paths),
    enrolment: createAuthEnrolmentOptions(routes.paths, routes.account),
    // The unauthenticated auth POSTs declare no guards of their own, so without this their group is
    // emitted with no cross-origin defence at all.
    origin: originPolicy,
    approval,
    onRefuse,
    // An inheriting subgroup is keyed per route, so each `auth` group is keyed to keep one shared
    // budget, and the bare `admin` key hands its subgroups exactly `consoleLimitPolicy`.
    rateLimit: {
      auth: rateLimitPolicy,
      "auth.verify": rateLimitPolicy,
      "auth.verify.ceremony": rateLimitPolicy,
      "auth.enrol": rateLimitPolicy,
      "auth.enrol.ceremony": rateLimitPolicy,
      account: consoleLimitPolicy,
      admin: rateLimitPolicy,
    },
  });
}

/** Auth's part of the global chain: the cookie session, the notifier, the navbar identity and every auth route group's guards, refusing through the auth pages' hook. */
export function createAuthMiddleware(
  approval: Approval<AppEnv>,
  renderForbidden: AdminForbiddenRenderer,
  routes: AuthGuardedRoutes,
  notifier: (env: AppEnv) => AuthNotifier,
): MiddlewareContribution<AppEnv> {
  const onRefuse = authRefusal(renderForbidden);
  const authGuards = authGuardGroups(approval, onRefuse, routes);
  return {
    session: authSessionGuard,
    sessionMaxAgeAtLeastMs: authGuards.sessionMaxAgeAtLeastMs,
    // The notifier first: the navbar identity builds this request's auth services, which read it.
    globals: [authServicesGuard({ notifier, emailConfirmPath: routes.emailConfirm }), navIdentityGuard],
    guards: [
      ...authGuards.guards,
      // This app's own signed-in landing page, outside forge's account group but owing its guards.
      { paths: [routes.account], guards: accountGuards(routes) },
      // App-owned, so outside `authGuardGroups`, and on the same unkeyed budget as the /auth POSTs: a
      // token grind costs a D1 read and a nonce consume per hit. `shape` and `origin` hold the confirming POST.
      {
        paths: [routes.emailConfirm],
        shape: [createMethodFilter("POST", requireFormContentType())],
        origin: originPolicy,
        rateLimit: rateLimitPolicy,
        onRefuse,
      },
    ],
  };
}
