import type { MiddlewareContribution } from "@y-core/forge/app";
import type { RateLimitOptions } from "@y-core/forge/security";

import type { AppEnv } from "../../app/types";

// `RATE_LIMITER`'s window is fixed in `wrangler.jsonc`, so the key is all a group on it can tighten —
// unkeyed here, so spreading attempts across the guarded paths buys none.
/** The strict per-caller budget on `RATE_LIMITER`. */
export const rateLimitPolicy = { binding: "RATE_LIMITER" } satisfies RateLimitOptions<AppEnv>;

/** The rate limiter's part of the global chain: the optional `RATE_LIMITER` binding. */
export function createRateLimitMiddleware(): MiddlewareContribution<AppEnv> {
  return { bindings: [{ name: "RATE_LIMITER", methods: ["limit"], label: "a rate-limiter binding", optional: true }] };
}
