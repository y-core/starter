import { defineDbConfig } from "@y-core/forge/tooling/db/host";
import { deriveForgeSchemaSpecifier } from "@y-core/forge/tooling/db/host"; /* feature:auth */

export const dbConfig = defineDbConfig({
  schemas: [
    deriveForgeSchemaSpecifier("auth/relying"), // feature:auth
    "src/showcase/schema.sql", // feature:showcase
    // Loaded in this order, so a file with a FOREIGN KEY comes after the file declaring its target.
  ],
  seeds: ["config/db/seeds"],
  migrations: "config/db/migrations",
  snapshot: "config/db/schema.snapshot.json",
});
