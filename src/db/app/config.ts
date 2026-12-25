import { createEnvRef } from "@y-core/forge/config";
import { v } from "@y-core/forge/validation";

// The `DB` binding never exposes its own id, and `forge db backup` files every dump under it.
export const DatabaseConfigEntries = { database: v.object({ id: v.pipe(v.string(), v.minLength(1)) }) };

export const databaseConfig = { database: { id: createEnvRef("D1_DATABASE_ID") } };
