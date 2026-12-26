import { createFakeAssetsFetcher } from "@y-core/forge/testing";
import { createFakeD1, createFakeR2 } from "@y-core/forge/testing"; // feature:db

import type { AppEnv } from "../../src/app/types";
import { CONFIG_ENV, createTestEnv } from "../env";
import { createAuthHost } from "./auth/host"; /* feature:auth */

// feature:db:begin

const DUMP = "PRAGMA defer_foreign_keys=TRUE;\nCREATE TABLE notes (id TEXT PRIMARY KEY);\n";

export function backupObjects(takenAt: string, complete = true): Record<string, string> {
  const key = `d1-backups/db_local/${takenAt}-00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683.sql`;
  if (!complete) return { [key]: DUMP };
  const sidecar = {
    key,
    databaseId: "db_local",
    bookmark: "00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683",
    takenAt,
    size: new TextEncoder().encode(DUMP).byteLength,
    md5: "0".repeat(32),
    sha256: "0".repeat(64),
    schemaDigest: "0".repeat(64),
    migrationHead: null,
    rows: { notes: 0 },
    hazards: [],
  };
  return { [key]: DUMP, [key.replace(/\.sql$/, ".json")]: JSON.stringify(sidecar) };
}
// feature:db:end

function createTestBindings(): Record<string, unknown> {
  const bindings: Record<string, unknown> = {};
  bindings.DB = createFakeD1(); // feature:db
  bindings.BACKUPS = createFakeR2(backupObjects(new Date().toISOString())); // feature:db
  bindings.AUTH = createAuthHost().binding; // feature:auth
  return bindings;
}

export const SITE_ORIGIN = "https://example.com";

/** Fresh per call, so no spec reads another's store; its assets serve no path. */
export function createMinimumEnv(): AppEnv {
  return createTestEnv({ ASSETS: createFakeAssetsFetcher({}), SITE_ORIGIN, ...CONFIG_ENV, ...createTestBindings() });
}
