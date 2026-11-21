import type { AppEnv } from "../../../src/app/types";
import { createMinimumEnv } from "../bindings";

/** A `SHOWCASE_RATE_LIMITER` fake whose every `limit` call answers `success`. */
export const limiterAnswering = (success: boolean) => ({ limit: async () => ({ success }) });

/** The minimum env plus a `SHOWCASE_RATE_LIMITER` that admits every call, with `bindings` spread over both. */
export function createShowcaseEnv(bindings: Record<string, unknown> = {}): AppEnv {
  return { ...createMinimumEnv(), SHOWCASE_RATE_LIMITER: limiterAnswering(true), ...bindings } as unknown as AppEnv;
}
