import { createConfig, createEnvRef } from "@y-core/forge/config";
import { importKeyRing } from "@y-core/forge/crypto/keyring";
import type { KeyRingResolver } from "@y-core/forge/crypto/keyring";
import type { OriginProtectionOptions, SecurityHeadersOptions } from "@y-core/forge/security";
import { BaseUrlConfigSchema, createSharedSecretCheck, nonceKey } from "@y-core/forge/security";
import { TURNSTILE_CSP } from "@y-core/forge/security"; /* feature:turnstile */
import { v } from "@y-core/forge/validation";

import { AuthConfigEntries, authConfig } from "../auth/app/config"; /* feature:auth */
import { DatabaseConfigEntries, databaseConfig } from "../db/app/config"; /* feature:db */
import { EmailConfigEntries, emailConfig } from "../email/app/config"; /* feature:email */
import { ShowcaseConfigEntries, showcaseConfig } from "../showcase/app/config"; /* feature:showcase */
import { secret } from "./secrets";
import type { AppEnv } from "./types";

/** The fallback when the environment's `SITE_ORIGIN` is unset. */
export const SITE_ORIGIN = "https://forge-starter.workers.dev";

// warden-allow code-rules-module-state — filled once at load from constants, never by a request
const WIDGET_ORIGINS: string[] = [];
WIDGET_ORIGINS.push(TURNSTILE_CSP); /* feature:turnstile */

// Adding a key here is a regression rather than hardening: `styleSrc`, `fontSrc`, COOP, CORP and
// HSTS are forge's defaults already, and naming a `permissionsPolicy` feature *enables* it.
/** Layered by `#app/relax` alone and never widened here. */
export const securityHeaders: SecurityHeadersOptions = {
  scriptSrc: ["'self'", nonceKey, ...WIDGET_ORIGINS],
  connectSrc: ["'self'", ...WIDGET_ORIGINS],
  frameSrc: ["'self'", ...WIDGET_ORIGINS],
};

const appKey = secret("APP_KEY");
const healthSecret = secret("HEALTH_SECRET");

export const AppConfigSchema = v.object({
  site: v.object({
    // Set `SITE_ORIGIN` or edit the literal above for each deployment: `allowedOrigins` derives from it, so a deployment
    // served anywhere else answers every mutation with 403.
    url: v.pipe(v.optional(v.string(), SITE_ORIGIN), BaseUrlConfigSchema),
    indexable: v.pipe(
      v.unknown(),
      v.transform((flag): boolean => flag === "true"),
    ),
  }),
  security: v.object({ appKey: appKey.schema, healthSecret: healthSecret.schema }),
  ...AuthConfigEntries, // feature:auth
  ...DatabaseConfigEntries, // feature:db
  ...EmailConfigEntries, // feature:email
  ...ShowcaseConfigEntries, // feature:showcase
});

const appConfig = { site: { url: createEnvRef("SITE_ORIGIN"), indexable: createEnvRef("SITE_INDEXABLE") }, security: { appKey, healthSecret } };
Object.assign(appConfig, authConfig); /* feature:auth */
Object.assign(appConfig, databaseConfig); /* feature:db */
Object.assign(appConfig, emailConfig); /* feature:email */
Object.assign(appConfig, showcaseConfig); /* feature:showcase */

// `AppConfigSchema` stays on `v.object` rather than `strictObject`: it parses the Worker's environment bindings, not untrusted
// request input, and an extra binding is not an attack surface the way an extra form field is.
export const configStore = createConfig(appConfig, AppConfigSchema);

/** Every origin guard and auth guard group checks against this one list. */
export const originPolicy: OriginProtectionOptions<AppEnv> = { allowedOrigins: (c) => configStore.get(c.env).site.url.allowedOrigins };

/** Admits a request only when its `x-health-secret` header equals `HEALTH_SECRET`. */
export const monitorAccess = createSharedSecretCheck<AppEnv>("x-health-secret", (env) => configStore.get(env).security.healthSecret);

export const resolveCsrfRing: KeyRingResolver<AppEnv> = (bindings) => importKeyRing(configStore.get(bindings).security.appKey);
