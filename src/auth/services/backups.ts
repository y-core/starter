import { captureResult } from "@y-core/forge/result";
import type { Result } from "@y-core/forge/result";
import { listD1Backups } from "@y-core/forge/storage/backup";
import type { BackupBucket } from "@y-core/forge/storage/backup";

import type { BackupEntry } from "../model/types";

export function listBackups(bucket: BackupBucket, databaseId: string): Promise<Result<BackupEntry[]>> {
  return captureResult(async () => {
    const records = await listD1Backups(bucket, { databaseId });
    // Offered as `forge db backup pull` rather than served: forge's backup surface has no download, and
    // the pull is what checks the copy against the sidecar's sha256.
    return records.map((record) => ({
      key: record.key,
      takenAt: record.takenAt,
      size: record.size,
      pullCommand: record.complete ? `forge db backup pull ${record.key}` : null,
    }));
  });
}
