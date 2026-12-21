import type { AppEnv } from "../../../src/app/types";
import { createAdmittingLimiter } from "../../limiter";
import { createMinimumEnv } from "../bindings";

/** The minimum env plus a `SHOWCASE_RATE_LIMITER` that admits every call, with `bindings` spread over both. */
export function createShowcaseEnv(bindings: Record<string, unknown> = {}): AppEnv {
  return { ...createMinimumEnv(), SHOWCASE_RATE_LIMITER: createAdmittingLimiter(), ...bindings } as unknown as AppEnv;
}
