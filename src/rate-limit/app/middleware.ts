import type { MiddlewareContribution } from "@y-core/forge/app";
import type { RateLimitOptions } from "@y-core/forge/security";

import type { AppEnv } from "../../app/types";

// One `RATE_LIMITER` backs every group with its window fixed in `wrangler.jsonc`, so the key is all
// a group can tighten — unkeyed here, so spreading attempts across the guarded paths buys none.
/** The budget every contact and auth POST shares, keyed by caller alone; the showcase has its own. */
export const rateLimitPolicy = { binding: "RATE_LIMITER" } satisfies RateLimitOptions<AppEnv>;

/** The rate limiter's part of the global chain: the optional `RATE_LIMITER` binding. */
export function createRateLimitMiddleware(): MiddlewareContribution<AppEnv> {
  return { bindings: [{ name: "RATE_LIMITER", methods: ["limit"], label: "a rate-limiter binding", optional: true }] };
}
