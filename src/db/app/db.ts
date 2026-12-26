import type { HealthCheckFn } from "@y-core/forge/app";
import { findLatestD1Backup } from "@y-core/forge/storage/backup";
import { defineD1Binding } from "@y-core/forge/storage/db";

import { configStore } from "../../app/config";
import type { AppEnv } from "../../app/types";

export const database = defineD1Binding<AppEnv>({ name: "DB" });

// A daily backup, and two hours' slack for a run that starts late.
const BACKUP_MAX_AGE_MS = 26 * 60 * 60 * 1000;

const backupFresh: HealthCheckFn<AppEnv> = async (c) => {
  // warden-allow apps-code-review-raw-env — an R2 bucket binding, not a secret or a scalar setting
  const latest = await findLatestD1Backup(c.env.BACKUPS, { databaseId: configStore.get(c.env).database.id });
  return latest !== null && Date.now() - Date.parse(latest.takenAt) <= BACKUP_MAX_AGE_MS;
};

export const databaseHealth: Record<string, HealthCheckFn<AppEnv>> = { ...database.health, "DB:backup": backupFresh };
