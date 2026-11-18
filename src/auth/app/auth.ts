import { CoreIcon } from "@assets";
import type {
  AuthDeferral,
  AuthFactorRegistry,
  AuthNotifier,
  AuthSecondFactorKind,
  AuthSecondFactorOffer,
  AuthSecondFactorService,
  AuthStoreResult,
  UserStore,
} from "@y-core/forge/auth";
import {
  AuthStoreError,
  createAdminUserStore,
  createAuthSessionStore,
  createChallengeStore,
  createCredentialStore,
  createEmailChangeFlow,
  createEmailOtpFactor,
  createFactorRegistry,
  createFactorStore,
  createIdentityLinkStore,
  createNonceStore,
  createOtpStateStore,
  createPasskeyFactor,
  createRecoveryCodeFactor,
  createRecoveryCodeStore,
  createSecurityNotices,
  createSigninFlow,
  createSignupFlow,
  createTotpAppFactor,
  createUserStore,
  importAuthKeyRing,
  purgeAuthEphemera,
} from "@y-core/forge/auth";
import type {
  Approval,
  AuthEnrolmentGuardOptions,
  AuthGuardOptions,
  AuthRequestServices,
  AuthTurnstileOptions,
  AuthWebOptions,
  AuthWebPaths,
} from "@y-core/forge/auth/web";
import { authEnrolmentPaths, authPaths, defineApproval } from "@y-core/forge/auth/web";
import type { AppContext as ForgeAppContext, Middleware } from "@y-core/forge/context";
import { contextVar, getAppContext } from "@y-core/forge/context";
import { createKeyRingResolver, importKeyRing, type KeyRing } from "@y-core/forge/crypto/keyring";
import { createLogger, type Logger, requestLog } from "@y-core/forge/logging";
import { err, ok } from "@y-core/forge/result";
import { createAnonymousSession, sessionCtx } from "@y-core/forge/session";
import { createD1Client } from "@y-core/forge/storage/db";

import { configStore, originPolicy, resolveCsrfRing } from "../../app/config";
import type { AppConfig, AppEnv } from "../../app/types";
import { rateLimitPolicy } from "../../rate-limit/mod";
import { accountRouteMap, adminRouteMap, AUTH_APPROVAL_PATH, authPageRouteMap, authRouteMap } from "../routes";
import { SECOND_FACTOR_REQUIREMENTS } from "./config";

type AuthStores = ReturnType<typeof authStores>;

/** How recently a step-up must have happened for a mutation on the account or admin pages to stand. */
const STEP_UP_WINDOW_MS = 900_000;

const CHALLENGE_PREFIX = "chal";
const NONCE_PREFIX = "nonce";

const authServicesCtx = contextVar<Promise<AuthRequestServices>>("authRequestServices");
const authNotifierCtx = contextVar<AuthNotifier>("authNotifier");

/** Publishes the notifier the calling entry chose to every request, where its auth services are built. */
export function authNotifierGuard(notifier: AuthNotifier): Middleware {
  return (context, next) => {
    authNotifierCtx.set(getAppContext<AppEnv, Record<string, string>, AppConfig>(context), notifier);
    return next();
  };
}

/** The ring the session cookie is signed under, imported once per env. */
export const resolveSessionRing = createKeyRingResolver<AppEnv>((c) => importKeyRing(configStore.get(c.env).auth.sessionSecret));
/** The ring every auth factor and flow signs and seals under, imported once per env. */
export const resolveAuthRing = createKeyRingResolver<AppEnv>((c) => importAuthKeyRing(configStore.get(c.env).auth.keyRing));

/** Href builders for the mounted auth, account and admin route groups, so no path literal is written twice. */
export const authWebPaths: AuthWebPaths = { auth: authPaths(authRouteMap), account: authPaths(accountRouteMap), admin: authPaths(adminRouteMap) };

/** The challenge the anonymous auth forms and the approval prompt each render and verify. */
const authTurnstileOptions: AuthTurnstileOptions<AppEnv> = {};

/** What every forge auth loader, action and `register*` reads this deployment's seams off. */
export const authWebOptions: AuthWebOptions<AppEnv> = {
  resolveServices: resolveAuthRequestServices,
  paths: authWebPaths,
  icon: CoreIcon,
  // Where a completed sign-in lands. Forge defaults it to the passkey list, which a deployment that
  // switched passkeys off must not send anyone to.
  settledPath: authPageRouteMap.account.href(),
  turnstile: authTurnstileOptions,
};

/** The one administrator approval the elevate group and its prompt share, built per worker so each app holds its own. */
export function createAuthApproval(): Approval<AppEnv> {
  return defineApproval<AppEnv>({
    path: AUTH_APPROVAL_PATH,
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
export const authSessionGuard: Middleware = createAnonymousSession<AppEnv>({ storage: "cookie", ring: resolveSessionRing });

/** What every identity guard reads, shared between forge's groups and this app's account page. */
export const authIdentityOptions: AuthGuardOptions<AppEnv> = {
  sessions: async (c) => (await resolveAuthRequestServices(c)).sessions,
  signinPath: authWebPaths.auth.signin(),
  factors: async (c) => (await resolveAuthRequestServices(c)).factors,
  stepUpPath: authWebPaths.auth.verify.show(),
};

/** What the enrolment guards read, shared so this app's own account page demands what forge's does. */
export const authEnrolmentOptions: AuthEnrolmentGuardOptions<AppEnv> = {
  factors: async (c) => (await resolveAuthRequestServices(c)).factors,
  // Total over both enrollable kinds, so a session owing an authenticator app is never sent to
  // the passkey page — which could not clear the enrolment and would loop against the guard.
  enrolmentPaths: authEnrolmentPaths(authWebPaths.auth),
  stepUpPath: authWebPaths.auth.verify.show(),
  // This app's own page, never a forge one: a deployment with no second factor has no passkey
  // list to land on, and a settled path naming one would advertise the factor it switched off.
  settledPath: authPageRouteMap.account.href(),
  freshStepUpMaxAgeMs: STEP_UP_WINDOW_MS,
};

function authStores(env: AppEnv) {
  const db = createD1Client(env.DB);
  return {
    users: createUserStore(db),
    sessions: createAuthSessionStore(db),
    adminUsers: createAdminUserStore(db),
    enrolments: createFactorStore(db),
    credentials: createCredentialStore(db),
    identityLinks: createIdentityLinkStore(db),
    otpState: createOtpStateStore(db),
    challenges: createChallengeStore(db, { prefix: CHALLENGE_PREFIX }),
    nonces: createNonceStore(db, { prefix: NONCE_PREFIX }),
    recoveryCodes: createRecoveryCodeStore(db),
  };
}

// Throws on a failed run, because a scheduled run that silently stopped reclaiming is a disk that
// silently fills; a blocked or unfinished one is logged, since its remaining rows wait for the next.
/** Deletes lapsed challenges, nonces and sessions, aged security events and long-unverified accounts, driven by the worker's scheduled handler. */
export async function purgeAuthStores(env: AppEnv): Promise<void> {
  const outcome = await purgeAuthEphemera(createD1Client(env.DB), Date.now());
  if (!outcome.ok) throw outcome.error;
  const { blocked, complete } = outcome.data;
  if (blocked.length === 0 && complete) return;
  const logger = createLogger("auth");
  logger.warn("auth.purge.incomplete", { blocked, complete });
  await logger.flush();
}

async function authAddress(users: UserStore, userId: string): Promise<AuthStoreResult<string>> {
  const found = await users.findById(userId);
  if (!found.ok) return found;
  return found.data ? ok(found.data.email) : err(new AuthStoreError("unavailable", "address"));
}

async function requireAuthAddress(users: UserStore, userId: string): Promise<string> {
  const found = await authAddress(users, userId);
  if (!found.ok) throw new Error("auth: no address for the identity a challenge was issued to");
  return found.data;
}

/** What the factors this deployment builds are held against, beyond the stores themselves. */
interface AuthFactorOptions {
  readonly rpId: string;
  readonly rpName: string;
  readonly origin: string;
  /** This request's session; the challenge every passkey ceremony issues is bound to it. */
  readonly sessionId: string;
  /** Delivers every code and link this request issues; one instance, shared by the factors and the flows. */
  readonly notifier: AuthNotifier;
  readonly logger: Logger;
}

function authFactors(stores: AuthStores, keys: KeyRing, options: AuthFactorOptions): AuthFactorRegistry {
  const emailOtp = createEmailOtpFactor({
    keys,
    state: stores.otpState,
    nonces: stores.nonces,
    notifier: options.notifier,
    address: (userId) => authAddress(stores.users, userId),
    logger: options.logger,
  });
  const passkeyFactor = createPasskeyFactor({
    rpId: options.rpId,
    rpName: options.rpName,
    origin: options.origin,
    sessionId: options.sessionId,
    users: stores.users,
    factors: stores.enrolments,
    credentials: stores.credentials,
    challenges: stores.challenges,
    subject: async (userId) => {
      const email = await requireAuthAddress(stores.users, userId);
      return { name: email, displayName: email };
    },
  });
  const totpFactor = createTotpAppFactor({
    keys,
    factors: stores.enrolments,
    challenges: stores.challenges,
    issuer: options.rpName,
    account: (userId) => requireAuthAddress(stores.users, userId),
  });
  const built: Record<AuthSecondFactorKind, AuthSecondFactorService> = { "totp-app": totpFactor, passkey: passkeyFactor };
  // Every page, guard and ceremony forge serves derives from `offered`, so a factor filtered out here
  // is invisible rather than merely unlinked.
  const offered = Object.entries(SECOND_FACTOR_REQUIREMENTS).flatMap(([kind, requirement]): AuthSecondFactorOffer[] =>
    requirement === "off" ? [] : [{ service: built[kind as AuthSecondFactorKind], requirement }],
  );
  const [first, ...rest] = offered;
  if (first === undefined) return createFactorRegistry(stores.enrolments, { primary: emailOtp });
  const recovery = createRecoveryCodeFactor({ factors: stores.enrolments, codes: stores.recoveryCodes });
  return createFactorRegistry(stores.enrolments, { primary: emailOtp, second: { offered: [first, ...rest], recovery } });
}

/** The domain services one auth request runs against — the `resolveServices` seam, built once per request. */
export function resolveAuthRequestServices(c: ForgeAppContext<AppEnv>): Promise<AuthRequestServices> {
  const resolved = authServicesCtx.getOptional(c);
  if (resolved !== undefined) return resolved;
  const building = buildAuthRequestServices(c);
  authServicesCtx.set(c, building);
  return building;
}

async function buildAuthRequestServices(c: ForgeAppContext<AppEnv>): Promise<AuthRequestServices> {
  const config = configStore.get(c.env);
  const keys = await resolveAuthRing(c);
  const stores = authStores(c.env);
  const notifier = authNotifierCtx.get(c);
  const defer: AuthDeferral = (work) => c.executionCtx.waitUntil(work);
  const logger = requestLog.get(c);
  const factors = authFactors(stores, keys, {
    rpId: config.site.url.hostname,
    rpName: config.auth.rpName,
    origin: config.site.url.origin,
    sessionId: sessionCtx.get(c).id,
    notifier,
    logger,
  });

  return {
    users: stores.users,
    sessions: stores.sessions,
    notices: createSecurityNotices({ notifier, defer, logger }),
    credentials: stores.credentials,
    factors,
    enrolments: stores.enrolments,
    signin: createSigninFlow({ keys, users: stores.users, factors, state: stores.otpState, nonces: stores.nonces, defer, logger }),
    signup: createSignupFlow({ users: stores.users, factors, defer, logger }),
    emailChange: createEmailChangeFlow({
      keys,
      users: stores.users,
      nonces: stores.nonces,
      notifier,
      defer,
      logger,
      confirmUrl: (token) => `${config.site.url.origin}${authPageRouteMap.authEmailConfirm.href()}?token=${encodeURIComponent(token)}`,
    }),
    admin: stores.adminUsers,
  };
}
