/** The host half of this app's database position, loaded by `forge db` through the default export. */
import type { DbHostConfig } from "@y-core/forge/tooling/db";
import { forgeSchema } from "@y-core/forge/tooling/db"; /* feature:auth */

const SCHEMAS: string[] = [];
SCHEMAS.push(forgeSchema("auth")); /* feature:auth */

export default {
  schemas: SCHEMAS,
  seeds: ["config/db/seeds"],
  migrations: "config/db/migrations",
  snapshot: "config/db/schema.snapshot.json",
} satisfies DbHostConfig;
