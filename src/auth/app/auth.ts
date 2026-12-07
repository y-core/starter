import { CoreIcon } from "@assets";
import type { AuthNotifier, AuthSecondFactorKind, TotpSecretPurgeOptions } from "@y-core/forge/auth";
import { importAuthKeyRing, purgeAuthEphemera, purgeStaleTotpSecrets } from "@y-core/forge/auth";
import type {
  Approval,
  AuthEnrolmentGuardOptions,
  AuthGuardOptions,
  AuthSecondFactorOffers,
  AuthTurnstileOptions,
  AuthWebOptions,
  AuthWebPaths,
} from "@y-core/forge/auth/web";
import { listAuthEnrolmentPaths, createAuthRequestServices, defineApproval } from "@y-core/forge/auth/web";
import type { AppContext as ForgeAppContext, Middleware } from "@y-core/forge/context";
import { createContextVar, getAppContext } from "@y-core/forge/context";
import { importKeyRing } from "@y-core/forge/crypto/keyring";
import type { KeyRingResolver } from "@y-core/forge/crypto/keyring";
import { createLogger } from "@y-core/forge/logging";
import type { LogChannel, Logger } from "@y-core/forge/logging";
import { createAnonymousSession } from "@y-core/forge/session";
import type { SessionMiddleware } from "@y-core/forge/session";
import { createD1Client } from "@y-core/forge/storage/db";

import { configStore, originPolicy, resolveCsrfRing } from "../../app/config";
import type { AppEnv } from "../../app/types";
import { database } from "../../db/mod";
import { rateLimitPolicy } from "../../rate-limit/mod";
import { SECOND_FACTOR_REQUIREMENTS } from "./config";

/** How recently a step-up must have happened for a mutation on the account or admin pages to stand. */
const STEP_UP_WINDOW_MS = 900_000;

const TOTP_SECRET_IDLE_MS = 90 * 86_400_000;

const authSeamsCtx = createContextVar<AuthServiceSeams>("authServiceSeams");

/** What the composition point hands every request's auth services. */
export interface AuthServiceSeams {
  readonly notifier: (env: AppEnv) => AuthNotifier;
  readonly emailConfirmPath: string;
}

/** Publishes the seams the calling entry chose to every request, where its auth services are built. */
export function authServicesGuard(seams: AuthServiceSeams): Middleware {
  return (context, next) => {
    authSeamsCtx.set(getAppContext<AppEnv>(context), seams);
    return next();
  };
}

/** The `APP_KEY` ring the session cookie is signed under; `createAnonymousSession` imports it once per env. */
const resolveSessionRing: KeyRingResolver<AppEnv> = (env) => importKeyRing(configStore.get(env).security.appKey);
/** The `AUTH_KEY` ring every auth factor and flow signs and seals under; forge's auth services import it once per env. */
const resolveAuthKeyRing: KeyRingResolver<AppEnv> = (env) => importAuthKeyRing(configStore.get(env).auth.keyRing);

/** The challenge the anonymous auth forms and the approval prompt each render and verify. */
const authTurnstileOptions: AuthTurnstileOptions<AppEnv> = {};

/** What every forge auth loader, action and `register*` reads this deployment's seams off. */
export function createAuthWebOptions(paths: AuthWebPaths, settledPath: string): AuthWebOptions<AppEnv> {
  return {
    resolveServices: resolveAuthRequestServices,
    paths,
    icon: CoreIcon,
    // Where a completed sign-in lands. Forge defaults it to the passkey list, which a deployment that
    // switched passkeys off must not send anyone to.
    settledPath,
    turnstile: authTurnstileOptions,
  };
}

/** The one administrator approval the elevate group and its prompt share, built per worker so each app holds its own. */
export function createAuthApproval(path: string): Approval<AppEnv> {
  return defineApproval<AppEnv>({
    path,
    code: (c) => configStore.get(c.env).auth.approvalCode,
    origin: originPolicy,
    rateLimit: rateLimitPolicy,
    ring: resolveCsrfRing,
    turnstile: authTurnstileOptions,
  });
}

// In the cookie rather than KV: the signed-in identity is an `auth_sessions` row, so the cookie holds
// only its token and the visitor state a sign-in carries until it completes.
/** The signed session every auth guard and action reads. */
export const authSessionGuard: SessionMiddleware = createAnonymousSession<AppEnv>({ storage: "cookie", ring: resolveSessionRing });

/** What every identity guard reads, shared between forge's groups and this app's account page. */
export function createAuthIdentityOptions(paths: AuthWebPaths): AuthGuardOptions<AppEnv> {
  return {
    services: resolveAuthRequestServices,
    signinPath: paths.auth.signin(),
    factors: async (c) => (await resolveAuthRequestServices(c)).factors,
    stepUpPath: paths.auth.verify.show(),
  };
}

/** What the enrolment guards read, shared so this app's own account page demands what forge's does. */
export function createAuthEnrolmentOptions(paths: AuthWebPaths, settledPath: string): AuthEnrolmentGuardOptions<AppEnv> {
  return {
    factors: async (c) => (await resolveAuthRequestServices(c)).factors,
    // Total over both enrollable kinds, so a session owing an authenticator app is never sent to
    // the passkey page — which could not clear the enrolment and would loop against the guard.
    enrolmentPaths: listAuthEnrolmentPaths(paths.auth),
    stepUpPath: paths.auth.verify.show(),
    // This app's own page, never a forge one: a deployment with no second factor has no passkey
    // list to land on, and a settled path naming one would advertise the factor it switched off.
    settledPath,
    freshStepUpMaxAgeMs: STEP_UP_WINDOW_MS,
  };
}

// `info`, as forge's own client logger floors at `warn`: the client writes every query at `debug`.
/** The logger a scheduled purge and its D1 client write to. */
function purgeLogger(logChannels: LogChannel[]): Logger {
  return createLogger("auth", { channels: logChannels, minLevel: "info" });
}

// Throws on a failed run, because a scheduled run that silently stopped reclaiming is a disk that
// silently fills; a blocked or unfinished one is logged, since its remaining rows wait for the next.
/** Deletes lapsed challenges, nonces and sessions, aged security events and long-unverified accounts, driven by the worker's scheduled handler. */
export async function purgeAuthStores(env: AppEnv, logChannels: LogChannel[]): Promise<void> {
  const logger = purgeLogger(logChannels);
  try {
    const outcome = await purgeAuthEphemera(createD1Client(env.DB, { logger }), Date.now());
    if (!outcome.ok) throw outcome.error;
    const { blocked, complete } = outcome.data;
    if (blocked.length === 0 && complete) return;
    logger.warn("auth.purge.incomplete", { blocked, complete });
  } finally {
    await logger.flush();
  }
}

function offeredSecondFactors(): TotpSecretPurgeOptions["factors"] {
  const kinds = Object.keys(SECOND_FACTOR_REQUIREMENTS) as AuthSecondFactorKind[];
  return {
    offered: kinds.filter((kind) => SECOND_FACTOR_REQUIREMENTS[kind] !== "off"),
    mandatory: kinds.filter((kind) => SECOND_FACTOR_REQUIREMENTS[kind] === "mandatory"),
  };
}

// Skipped rather than called where `totp-app` is not mandatory: forge refuses the purge there by
// throwing, because a dropped secret would leave its owner nothing asking them to re-enrol.
/** Drops authenticator-app secrets sealed under a retired key and long unverified, driven by the worker's scheduled handler. */
export async function purgeStaleTotpStores(env: AppEnv, logChannels: LogChannel[]): Promise<void> {
  const factors = offeredSecondFactors();
  if (!factors.mandatory.includes("totp-app")) return;
  const keys = await importAuthKeyRing(configStore.get(env).auth.keyRing);
  const logger = purgeLogger(logChannels);
  try {
    const db = createD1Client(env.DB, { logger });
    const outcome = await purgeStaleTotpSecrets(db, Date.now(), { keys, idleForMs: TOTP_SECRET_IDLE_MS, factors });
    if (!outcome.ok) throw outcome.error;
    const { purged, kept } = outcome.data;
    logger.info("auth.totp-purge", { purged, kept });
  } finally {
    await logger.flush();
  }
}

// Every page, guard and ceremony forge serves derives from these offers, so a factor left out here
// is invisible rather than merely unlinked.
function secondFactorOffers(): AuthSecondFactorOffers<AppEnv> {
  const { "totp-app": totpApp, passkey } = SECOND_FACTOR_REQUIREMENTS;
  // Read per request off the validated config, so `createAuthRequestServices` checks the value config holds, not a copy.
  const rpName = (c: ForgeAppContext<AppEnv>) => configStore.get(c.env).auth.rpName;
  return {
    ...(totpApp === "off" ? {} : { "totp-app": { issuer: rpName, requirement: totpApp } }),
    ...(passkey === "off"
      ? {}
      : {
          passkey: {
            rpId: (c: ForgeAppContext<AppEnv>) => configStore.get(c.env).site.url.hostname,
            rpName,
            origin: (c: ForgeAppContext<AppEnv>) => configStore.get(c.env).site.url.origin,
            requirement: passkey,
          },
        }),
  };
}

/** The domain services one auth request runs against — the `resolveServices` seam, built once per request — and the session store the guards resolve through. */
export const resolveAuthRequestServices = createAuthRequestServices<AppEnv>({
  auth: { ring: resolveAuthKeyRing },
  db: (c) => database.client(c),
  notifier: (c) => authSeamsCtx.get(c).notifier(c.env),
  defer: (c) => (work) => c.executionCtx.waitUntil(work),
  confirmUrl: (c, token) => `${configStore.get(c.env).site.url.origin}${authSeamsCtx.get(c).emailConfirmPath}?token=${encodeURIComponent(token)}`,
  secondFactors: secondFactorOffers(),
});
