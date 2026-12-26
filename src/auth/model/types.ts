import type { content } from "./auth.content";

export type AuthRefusalContent = typeof content.forbidden | typeof content.unavailable;

export type AuthStepUpContent = typeof content.stepUp;

export type BackupsContent = typeof content.backups;

export interface BackupEntry {
  readonly key: string;
  /** ISO 8601. */
  readonly takenAt: string;
  /** In bytes. */
  readonly size: number;
  /** `null` for a dump whose sidecar was never written, which is listed but not offered. */
  readonly pullCommand: string | null;
}

export type BackupsPageData = { readonly failed: true } | { readonly failed: false; readonly backups: readonly BackupEntry[] };
