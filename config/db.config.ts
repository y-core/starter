/** The host half of this app's database position, loaded by `forge db` through the default export. */
import { defineDbConfig } from "@y-core/forge/tooling/db/host";
import { deriveForgeSchemaSpecifier } from "@y-core/forge/tooling/db/host"; /* feature:auth */

export default defineDbConfig({
  schemas: [
    deriveForgeSchemaSpecifier("auth"), // feature:auth
    "config/db/schema.sql", // feature:showcase
    // Loaded in this order, so a file with a FOREIGN KEY comes after the file declaring its target.
  ],
  seeds: ["config/db/seeds"],
  migrations: "config/db/migrations",
  snapshot: "config/db/schema.snapshot.json",
});
