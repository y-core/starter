import { createEnvRef } from "@y-core/forge/config";
import { v } from "@y-core/forge/validation";

// The `DB` binding never exposes its own id, and `forge db backup` files every dump under it.
/** The db slice's entries in `AppConfigSchema`, spread into it by the core config. @public */
export const DatabaseConfigEntries = { database: v.object({ id: v.pipe(v.string(), v.minLength(1)) }) };

/** The db slice's entries in `appConfig`, read from the environment the schema above validates. @public */
export const databaseConfig = { database: { id: createEnvRef("D1_DATABASE_ID") } };
