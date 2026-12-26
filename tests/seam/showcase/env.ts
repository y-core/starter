import type { AppEnv } from "../../../src/app/types";
import { createTestEnv } from "../../env";
import { createAdmittingLimiter } from "../../limiter";
import { createMinimumEnv } from "../bindings";

export function createShowcaseEnv(bindings: Record<string, unknown> = {}): AppEnv {
  return createTestEnv({ ...createMinimumEnv(), SHOWCASE_RATE_LIMITER: createAdmittingLimiter(), ...bindings });
}
