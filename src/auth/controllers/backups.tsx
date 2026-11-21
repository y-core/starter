/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { listD1Backups } from "@y-core/forge/storage/backup";

import { definePage } from "../../app/handlers";
import { content } from "../model/auth.content";
import type { BackupEntry } from "../model/types";
import { adminPageRouteMap } from "../routes";
import { BackupsView } from "../views/backups";

// Offered as `forge db backup pull` rather than served: forge's backup surface has no download, and
// the pull is what checks the copy against the sidecar's sha256.
export const backupsController = definePage(adminPageRouteMap.backups.list, {
  cache: "no-store",
  loader: async (c, config) => {
    const records = await listD1Backups(c.env.BACKUPS, { databaseId: config.database.id });
    const backups: BackupEntry[] = records.map((record) => ({
      key: record.key,
      takenAt: record.takenAt,
      size: record.size,
      pullCommand: record.complete ? `forge db backup pull ${record.key}` : null,
    }));
    return { backups };
  },
  view: (c, _config, state) =>
    renderShell(
      c,
      <div class='mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-16'>
        <BackupsView content={content.backups} backups={state.data.backups} />
      </div>,
      { mount: "app", page: "admin-backups", meta: { title: content.backups.title, robots: "noindex" } },
    ),
});
