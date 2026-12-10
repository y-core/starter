import { createFakeAssetsFetcher } from "@y-core/forge/testing";
import { createFakeD1, createFakeR2 } from "@y-core/forge/testing"; // feature:db

import type { AppEnv } from "../../src/app/types";
import { CONFIG_ENV } from "../env";
import { createFakeIssuer } from "./auth/issuer"; /* feature:auth */

// feature:db:begin

const DUMP = "PRAGMA defer_foreign_keys=TRUE;\nCREATE TABLE notes (id TEXT PRIMARY KEY);\n";

/** One dump of `db_local` taken at `takenAt`, with its sidecar unless `complete` is false, keyed as `forge db backup` keeps them. */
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

/** Fresh fakes for every binding the global chain refuses to serve without, and a backup taken now so the health route passes. */
export function createTestBindings(): Record<string, unknown> {
  const bindings: Record<string, unknown> = {};
  bindings.DB = createFakeD1(); // feature:db
  bindings.BACKUPS = createFakeR2(backupObjects(new Date().toISOString())); // feature:db
  bindings.AUTH = createFakeIssuer().binding; // feature:auth
  return bindings;
}

/** The origin the minimum env names, which the specs drive and send as `Origin`. */
export const SITE_ORIGIN = "https://example.com";

/** The smallest env the app boots on, fresh per call so no spec reads another's store, with assets that serve no path. */
export function createMinimumEnv(): AppEnv {
  return { ASSETS: createFakeAssetsFetcher({}), SITE_ORIGIN, ...CONFIG_ENV, ...createTestBindings() } as unknown as AppEnv;
}
