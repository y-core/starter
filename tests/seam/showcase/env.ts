import type { AppEnv } from "../../../src/app/types";
import { createAdmittingLimiter } from "../../limiter";
import { createMinimumEnv } from "../bindings";

export function createShowcaseEnv(bindings: Record<string, unknown> = {}): AppEnv {
  return { ...createMinimumEnv(), SHOWCASE_RATE_LIMITER: createAdmittingLimiter(), ...bindings } as unknown as AppEnv;
}
