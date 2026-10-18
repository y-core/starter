import { defineD1Binding } from "@y-core/forge/storage/db";

import type { AppEnv } from "../../app/types";
import type { HealthSlots } from "../../controllers/health";

/** The `DB` D1 binding, declared once for the boot check, the schema monitor and the health route. */
export const database = defineD1Binding<AppEnv>({ name: "DB" });

/** Contributes the `DB` binding and schema checks to the health route. */
export function registerDatabase(health: HealthSlots): void {
  health.contribute(database.health);
}
