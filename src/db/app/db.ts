import type { HealthCheckFn } from "@y-core/forge/app";
import { findLatestD1Backup } from "@y-core/forge/storage/backup";
import { defineD1Binding } from "@y-core/forge/storage/db";

import { configStore } from "../../app/config";
import type { AppEnv } from "../../app/types";

/** The `DB` D1 binding, declared once for the boot check, the schema monitor and the health route. */
export const database = defineD1Binding<AppEnv>({ name: "DB" });

// A daily backup, and two hours' slack for a run that starts late.
const BACKUP_MAX_AGE_MS = 26 * 60 * 60 * 1000;

/** Whether the newest complete backup of the deployed database is at most 26 hours old; a database never backed up fails it. */
const backupFresh: HealthCheckFn<AppEnv> = async (c) => {
  const latest = await findLatestD1Backup(c.env.BACKUPS, { databaseId: configStore.get(c.env).database.id });
  return latest !== null && Date.now() - Date.parse(latest.takenAt) <= BACKUP_MAX_AGE_MS;
};

/** The `DB` binding, schema and backup checks on the health route. */
export const databaseHealth: Record<string, HealthCheckFn<AppEnv>> = { ...database.health, "DB:backup": backupFresh };
