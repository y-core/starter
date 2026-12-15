import { createAuthRelying } from "@y-core/forge/auth/relying";
import type { AuthRelyingKit } from "@y-core/forge/auth/relying";
import { importKeyRing } from "@y-core/forge/crypto/keyring";
import type { KeyRingResolver } from "@y-core/forge/crypto/keyring";
import type { Logger } from "@y-core/forge/logging";
import type { RateLimitOptions } from "@y-core/forge/security";
import { createAnonymousSession } from "@y-core/forge/session";
import type { SessionMiddleware } from "@y-core/forge/session";
import { createD1Client } from "@y-core/forge/storage/db";

import { configStore, originPolicy } from "../../app/config";
import type { AppEnv } from "../../app/types";
import { authRelyingRouteMap } from "../routes";

// A sign-in or a step-up spends a call going out and another at the callback, after the auth host has
// already issued a code, so these navigations draw on `AUTH_RATE_LIMITER`, never on `RATE_LIMITER`'s strict one.
/** The relying routes' budget — sign-ins, callback, step-up and sign-out — keyed by caller alone. */
export const relyingLimitPolicy = { binding: "AUTH_RATE_LIMITER" } satisfies RateLimitOptions<AppEnv>;

const resolveSessionRing: KeyRingResolver<AppEnv> = (env) => importKeyRing(configStore.get(env).security.appKey);

/** The query parameter the relying routes read the same-origin return-to from, handed to the kit as its `returnParam`. */
export const RETURN_TO_PARAM = "next";

// The auth host holds what can be revoked, so the cookie carries only this app's own session token.
/** The signed session every auth guard and route reads. */
export const authSessionGuard: SessionMiddleware = createAnonymousSession<AppEnv>({ storage: "cookie", ring: resolveSessionRing });

/** Central auth as this app mounts it: the routes, guards, nav, account link and deletion cron over the `AUTH` binding. */
export type AuthKit = AuthRelyingKit<AppEnv>;

// The issuer, client id and public origin are vars, so the kit is built from an env.
/** Builds central auth from an env's validated config, signing in against `AUTH_ISSUER` and returning visitors to `SITE_ORIGIN`. */
export function createAuthKit(env: AppEnv, logger?: Logger): AuthKit {
  const config = configStore.get(env);
  return createAuthRelying<AppEnv>({
    issuer: config.auth.issuer,
    clientId: config.auth.clientId,
    binding: (e) => e.AUTH,
    clientSecret: (e) => configStore.get(e).auth.clientSecret,
    // The redirect and post-logout URIs are built on this, never on the request's own URL, so they
    // match the URIs registered for the client behind any proxy.
    publicOrigin: config.site.url.origin,
    routes: authRelyingRouteMap,
    returnParam: RETURN_TO_PARAM,
    // The account page is the auth host's, so this app's page stays where it was.
    nav: { account: { newTab: true } },
    origin: originPolicy,
    rateLimit: relyingLimitPolicy,
    signOut: { global: "back-channel" },
    deletions: {
      db: (e) => createD1Client(e.DB, logger === undefined ? {} : { logger }),
      // No table here holds a `user_id`, so neither a deletion nor a pruned feed leaves rows to remove
      // or reconcile; `tests/unit/auth/auth.test.ts` fails once one does.
      onDeletions: () => undefined,
      reconcileGap: () => Promise.resolve(true),
      ...(logger === undefined ? {} : { logger: () => logger }),
    },
  });
}
