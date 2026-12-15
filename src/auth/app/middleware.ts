import type { MiddlewareContribution } from "@y-core/forge/app";
import { AUTH_FRESH_STEP_UP_MS } from "@y-core/forge/auth";
import { requireFreshStepUp } from "@y-core/forge/auth/web";
import type { AppContext, RefuseHook } from "@y-core/forge/context";
import { isHxRequest } from "@y-core/forge/render/htmx";
import { listRoutePaths } from "@y-core/forge/router";
import { deriveRouteKeySuffix } from "@y-core/forge/security";
import type { RateLimitOptions } from "@y-core/forge/security";

import type { AppEnv } from "../../app/types";
import { rateLimitPolicy } from "../../rate-limit/mod";
import { adminPageRouteMap, authRelyingRouteMap } from "../routes";
import { authSessionGuard, RETURN_TO_PARAM } from "./auth";
import type { AuthKit } from "./auth";

// A shared fallback bucket would let one header-less client exhaust every other's budget; forge
// answers a throwing key with 503 (`WORKERS_PLATFORM.md` §3b).
/** The signed-in console's budget on `RATE_LIMITER`, keyed `<ip>:<route pattern>`. */
export const consoleLimitPolicy: RateLimitOptions<AppEnv> = { ...rateLimitPolicy, keySuffix: deriveRouteKeySuffix };

/** A page the auth slice answers a refusal with, rendered by the slice's composition point. */
export type AuthRefusalPage = (c: AppContext<AppEnv>) => Response | Promise<Response>;

/** The pages for the refusals auth renders itself: a signed-in visitor without the `admin` role, the auth host out of reach, and a stale step-up returning to `next`. */
export interface AuthRefusalPages {
  readonly forbidden: AuthRefusalPage;
  readonly unavailable: AuthRefusalPage;
  readonly stepUp: (c: AppContext<AppEnv>, next: string) => Response | Promise<Response>;
}

/** Auth's part of the global chain: the cookie session, the navbar identity, the relying routes' guards and the admin pages' role gate. */
export function createAuthMiddleware(kit: AuthKit, pages: AuthRefusalPages): MiddlewareContribution<AppEnv> {
  // `auth` is the auth host failing to answer for a signed-in visitor (`FORGE_ERRORS.md` §3e): an outage, never a refusal.
  const onRefuse: RefuseHook<AppEnv> = (c, refusal) => {
    if (refusal.guard === "admin") return pages.forbidden(c);
    if (refusal.guard === "auth") return pages.unavailable(c);
    return undefined;
  };
  // A plain form's post names no return-to, so the step-up returns to the path it posted to, whose GET is the page.
  // An htmx swap cannot show a page, so forge's own fallback answers it with an `HX-Redirect` to the step-up.
  const onStaleStepUp: RefuseHook<AppEnv> = (c, refusal) =>
    refusal.guard === "step-up" && !isHxRequest(c) ? pages.stepUp(c, refusal.returnTo ?? c.url.pathname) : undefined;
  const admin = [
    kit.requireSignedIn({ onRefuse }),
    kit.requireRole(["admin"], { onRefuse }),
    requireFreshStepUp({
      stepUpPath: authRelyingRouteMap.stepUp.href(),
      freshStepUpMaxAgeMs: AUTH_FRESH_STEP_UP_MS,
      returnParam: RETURN_TO_PARAM,
      onRefuse: onStaleStepUp,
    }),
  ];
  return {
    ...kit.contribution,
    bindings: [
      ...(kit.contribution.bindings ?? []),
      { name: "AUTH_RATE_LIMITER", methods: ["limit"], label: "a rate-limiter binding", optional: true },
    ],
    session: authSessionGuard,
    // The navbar shows a signed-in visitor different destinations, so unguarded pages resolve the
    // identity too; `/api/` renders no navbar and would pay a back-channel call for nothing.
    globals: [{ middleware: kit.resolveSignedIn({ onRefuse }), exclude: ["/api/*"] }],
    guards: [...(kit.contribution.guards ?? []), { paths: listRoutePaths(adminPageRouteMap), rateLimit: consoleLimitPolicy, guards: admin }],
  };
}
