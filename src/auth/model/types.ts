import type { content } from "./auth.content";

/** The admin refusal page's copy. @public */
export type AdminForbiddenContent = typeof content.forbidden;

/** The backups page's copy. @public */
export type BackupsContent = typeof content.backups;

/** One dump as the backups page lists it. @public */
export interface BackupEntry {
  readonly key: string;
  /** ISO 8601. */
  readonly takenAt: string;
  /** In bytes. */
  readonly size: number;
  /** `null` for a dump whose sidecar was never written, which is listed but not offered. */
  readonly pullCommand: string | null;
}
