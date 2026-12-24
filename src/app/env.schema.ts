// GENERATED — do not edit; run `forge cf gen env`.

import { createVouchedCheck, v } from "@y-core/forge/validation";

/** The Worker's binding/var surface as a type — inferred from `EnvSchema`. */
export type Env = v.InferOutput<typeof EnvSchema>;

/** The Worker's binding/var surface as a runtime valibot schema. */
export const EnvSchema = v.object({
  LOGS_KV: v.pipe(
    v.custom<KVNamespace>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be a KV namespace binding"),
  ),
  SHOWCASE_KV: v.pipe(
    v.custom<KVNamespace>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be a KV namespace binding"),
  ),
  BACKUPS: v.pipe(
    v.custom<R2Bucket>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be an R2 bucket binding"),
  ),
  SHOWCASE_BUCKET: v.pipe(
    v.custom<R2Bucket>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be an R2 bucket binding"),
  ),
  DB: v.pipe(
    v.custom<D1Database>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be a D1 database binding"),
  ),
  RATE_LIMITER: v.pipe(
    v.custom<RateLimit>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be a rate-limit binding"),
  ),
  SHOWCASE_RATE_LIMITER: v.pipe(
    v.custom<RateLimit>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be a rate-limit binding"),
  ),
  AUTH_RATE_LIMITER: v.pipe(
    v.custom<RateLimit>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be a rate-limit binding"),
  ),
  ASSETS: v.pipe(
    v.custom<Fetcher>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be a Fetcher binding"),
  ),
  AUTH: v.pipe(
    v.custom<Fetcher>(() => true),
    createVouchedCheck((x) => typeof x === "object" && x !== null, "must be a service binding"),
  ),
  APP_KEY_ACTIVE: v.string(),
  AUTH_ISSUER: v.string(),
  AUTH_CLIENT_ID: v.string(),
  EMAIL_FROM: v.string(),
  EMAIL_TO: v.string(),
  D1_DATABASE_ID: v.string(),
  APP_KEY_A: v.string(),
  APP_KEY_B: v.string(),
  AUTH_CLIENT_SECRET: v.string(),
  EMAIL_API_KEY: v.string(),
  TURNSTILE_SECRET_KEY: v.string(),
  TURNSTILE_SITE_KEY: v.string(),
  HEALTH_SECRET: v.string(),
  DEV_MAILBOX_TOKEN: v.optional(v.string()),
  SHOWCASE_WEBHOOK_SECRET: v.optional(v.string()),
  SITE_INDEXABLE: v.optional(v.string()),
  SITE_ORIGIN: v.optional(v.string()),
});

/** Each rate-limit binding's top-level window from `wrangler.jsonc`'s `ratelimits`; an environment may set its own `limit`, never its `period`. */
export const RATELIMITS = {
  RATE_LIMITER: { limit: 5, period: 60 },
  SHOWCASE_RATE_LIMITER: { limit: 60, period: 60 },
  AUTH_RATE_LIMITER: { limit: 20, period: 60 },
} as const;

declare module "@y-core/forge/config" {
  interface DeclaredEnv extends Env {}
}
