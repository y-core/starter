import type { MiddlewareContribution } from "@y-core/forge/app";
import { AUTH_FRESH_STEP_UP_MS } from "@y-core/forge/auth";
import { createAuthRelyingGuards, requireClientRole } from "@y-core/forge/auth/relying";
import type { AuthRelyingRoutes, AuthRelyingServices } from "@y-core/forge/auth/relying";
import { requireAuth, requireFreshStepUp, resolveAuth } from "@y-core/forge/auth/web";
import type { AppContext, RefuseHook } from "@y-core/forge/context";
import { deriveRouteKeySuffix } from "@y-core/forge/security";
import type { RateLimitOptions } from "@y-core/forge/security";

import { originPolicy } from "../../app/config";
import type { AppEnv } from "../../app/types";
import { rateLimitPolicy } from "../../rate-limit/mod";
import { authSessionGuard } from "./auth";

// A shared fallback bucket would let one header-less client exhaust every other's budget; forge
// answers a throwing key with 503 (`WORKERS_PLATFORM.md` §3b).
/** The signed-in console's budget, keyed `<ip>:<route pattern>` so one page's limit is not another's. */
export const consoleLimitPolicy: RateLimitOptions<AppEnv> = { ...rateLimitPolicy, keySuffix: deriveRouteKeySuffix };

/** What `requireClientRole` answers a signed-in visitor without the `admin` role with, rendered by the slice's composition point. */
export type AdminForbiddenRenderer = (c: AppContext<AppEnv>) => Response | Promise<Response>;

/** What auth's part of the chain guards: forge's relying routes, and this slice's admin pages by path. */
export interface AuthGuardedRoutes {
  readonly relying: AuthRelyingRoutes;
  readonly admin: readonly string[];
}

function adminGuards(services: AuthRelyingServices<AppEnv>, routes: AuthGuardedRoutes, renderForbidden: AdminForbiddenRenderer) {
  const stepUpPath = routes.relying.stepUp.href();
  const onRefuse: RefuseHook<AppEnv> = (c, refusal) => (refusal.guard === "admin" ? renderForbidden(c) : undefined);
  return [
    requireAuth<AppEnv>({ services, factors: services.factors, signinPath: routes.relying.signin.href(), stepUpPath }),
    requireClientRole<AppEnv>(["admin"], { onRefuse }),
    requireFreshStepUp({ stepUpPath, freshStepUpMaxAgeMs: AUTH_FRESH_STEP_UP_MS }),
  ];
}

/** Auth's part of the global chain: the cookie session, the navbar identity, the relying routes' guards and the admin pages' role gate. */
export function createAuthMiddleware(
  services: AuthRelyingServices<AppEnv>,
  renderForbidden: AdminForbiddenRenderer,
  routes: AuthGuardedRoutes,
): MiddlewareContribution<AppEnv> {
  const relying = createAuthRelyingGuards<AppEnv>({ routes: routes.relying, origin: originPolicy, rateLimit: rateLimitPolicy });
  return {
    session: authSessionGuard,
    sessionMaxAgeAtLeastMs: relying.sessionMaxAgeAtLeastMs,
    // The navbar shows a signed-in visitor different destinations, so unguarded pages resolve the
    // identity too; `/api/` renders no navbar and would pay a back-channel call for nothing.
    globals: [{ middleware: resolveAuth<AppEnv>({ services }), exclude: ["/api/*"] }],
    guards: [
      ...relying.guards,
      { paths: [...routes.admin], rateLimit: consoleLimitPolicy, guards: adminGuards(services, routes, renderForbidden) },
    ],
  };
}
