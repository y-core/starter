/** GENERATED — do not edit; run `forge cf gen env`. */

import { v } from "@y-core/forge/validation";

/** The Worker's binding/var surface as a type — inferred from `EnvSchema`. */
export type Env = v.InferOutput<typeof EnvSchema>;

/** The Worker's binding/var surface as a runtime valibot schema. */
export const EnvSchema = v.object({
  LOGS_KV: v.custom<KVNamespace>((x) => typeof x === "object" && x !== null, "LOGS_KV must be a KV namespace binding"),
  SHOWCASE_KV: v.custom<KVNamespace>((x) => typeof x === "object" && x !== null, "SHOWCASE_KV must be a KV namespace binding"),
  BACKUPS: v.custom<R2Bucket>((x) => typeof x === "object" && x !== null, "BACKUPS must be an R2 bucket binding"),
  SHOWCASE_BUCKET: v.custom<R2Bucket>((x) => typeof x === "object" && x !== null, "SHOWCASE_BUCKET must be an R2 bucket binding"),
  DB: v.custom<D1Database>((x) => typeof x === "object" && x !== null, "DB must be a D1 database binding"),
  RATE_LIMITER: v.custom<RateLimit>((x) => typeof x === "object" && x !== null, "RATE_LIMITER must be a rate-limit binding"),
  SHOWCASE_RATE_LIMITER: v.custom<RateLimit>((x) => typeof x === "object" && x !== null, "SHOWCASE_RATE_LIMITER must be a rate-limit binding"),
  ASSETS: v.custom<Fetcher>((x) => typeof x === "object" && x !== null, "ASSETS must be a Fetcher binding"),
  APP_KEY_ACTIVE: v.string(),
  AUTH_KEY_ACTIVE: v.string(),
  EMAIL_FROM: v.string(),
  EMAIL_TO: v.string(),
  D1_DATABASE_ID: v.string(),
  APP_KEY_A: v.string(),
  APP_KEY_B: v.string(),
  AUTH_KEY_A: v.string(),
  AUTH_KEY_B: v.string(),
  ADMIN_APPROVAL_CODE: v.string(),
  EMAIL_API_KEY: v.string(),
  TURNSTILE_SECRET_KEY: v.string(),
  TURNSTILE_SITE_KEY: v.string(),
  SHOWCASE_WEBHOOK_SECRET: v.string(),
  HEALTH_SECRET: v.string(),
  SITE_INDEXABLE: v.optional(v.string()),
  SITE_ORIGIN: v.optional(v.string()),
});

/** Each rate-limit binding's top-level window from `wrangler.jsonc`'s `ratelimits`; an environment may set its own `limit`, never its `period`. */
export const RATELIMITS = { RATE_LIMITER: { limit: 5, period: 60 }, SHOWCASE_RATE_LIMITER: { limit: 60, period: 60 } } as const;

declare module "@y-core/forge/config" {
  interface DeclaredEnv extends Env {}
}
