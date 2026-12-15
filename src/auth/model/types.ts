import type { content } from "./auth.content";

/** A refusal page's copy: the admin 403 or the auth host's outage. @public */
export type AuthRefusalContent = typeof content.forbidden | typeof content.unavailable;

/** The page a stale step-up is answered with. @public */
export type AuthStepUpContent = typeof content.stepUp;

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
