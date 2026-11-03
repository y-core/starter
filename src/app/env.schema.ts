/** GENERATED — do not edit; run `forge cf gen env`. */

import { v } from "@y-core/forge/validation";

/** The Worker's binding/var surface as a type — inferred from `EnvSchema`. */
export type Env = v.InferOutput<typeof EnvSchema>;

/** The Worker's binding/var surface as a runtime valibot schema. */
export const EnvSchema = v.object({
  AUTH_KV: v.custom<KVNamespace>((x) => typeof x === "object" && x !== null, "AUTH_KV must be a KV namespace binding"),
  LOGS_KV: v.custom<KVNamespace>((x) => typeof x === "object" && x !== null, "LOGS_KV must be a KV namespace binding"),
  UPLOADS: v.custom<R2Bucket>((x) => typeof x === "object" && x !== null, "UPLOADS must be an R2 bucket binding"),
  BACKUPS: v.custom<R2Bucket>((x) => typeof x === "object" && x !== null, "BACKUPS must be an R2 bucket binding"),
  DB: v.custom<D1Database>((x) => typeof x === "object" && x !== null, "DB must be a D1 database binding"),
  RATE_LIMITER: v.custom<RateLimit>((x) => typeof x === "object" && x !== null, "RATE_LIMITER must be a rate-limit binding"),
  ASSETS: v.custom<Fetcher>((x) => typeof x === "object" && x !== null, "ASSETS must be a Fetcher binding"),
  EMAIL_FROM: v.string(),
  EMAIL_TO: v.string(),
  EMAIL_API_KEY: v.string(),
  TURNSTILE_SECRET_KEY: v.string(),
  TURNSTILE_SITE_KEY: v.string(),
  AUTH_KEY_RING: v.string(),
  SESSION_SECRET: v.string(),
  ADMIN_APPROVAL_CODE: v.string(),
  SIGNED_URL_KEY_RING: v.string(),
  CSRF_SECRET: v.string(),
  SITE_ORIGIN: v.optional(v.string()),
  LOG_LEVEL: v.optional(v.string()),
  SITE_INDEXABLE: v.optional(v.string()),
});

declare module "@y-core/forge/config" {
  interface DeclaredEnv extends Env {}
}
