import { createFakeRateLimit } from "@y-core/forge/testing";

/** A rate-limiter fake that admits every call, recording each key on `keys`. */
export function createAdmittingLimiter() {
  return createFakeRateLimit({ limit: Number.MAX_SAFE_INTEGER, period: 60 });
}

/** A rate-limiter fake that refuses each of `spentKeys`: a one-call budget per key, spent up front; `keys` lists only the calls made since. */
export async function createSpentLimiter(...spentKeys: string[]) {
  const limiter = createFakeRateLimit({ limit: 1, period: 60, now: () => 0 });
  // `createFakeRateLimit` cannot refuse a first call, so a refusing limiter spends its budget up front.
  for (const key of spentKeys) await limiter.limit({ key });
  return {
    limit: limiter.limit,
    get keys(): readonly string[] {
      return limiter.keys.slice(spentKeys.length);
    },
  };
}
