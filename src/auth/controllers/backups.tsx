/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { requestLog, serializeError } from "@y-core/forge/logging";

import { definePage } from "../../app/handlers";
import { content } from "../model/auth.content";
import type { BackupsPageData } from "../model/types";
import { adminPageRouteMap } from "../routes";
import { listBackups } from "../services/backups";
import { BackupsView } from "../views/backups";

export const backupsController = definePage(adminPageRouteMap.backups.list, {
  cache: "no-store",
  loader: async (c, config): Promise<BackupsPageData> => {
    // warden-allow apps-code-review-raw-env — an R2 bucket binding, not a secret or a scalar setting
    const listed = await listBackups(c.env.BACKUPS, config.database.id);
    if (listed.ok) return { failed: false, backups: listed.data };
    requestLog.get(c).error("Backups listing failed", { error: serializeError(listed.error) });
    return { failed: true };
  },
  view: (c, _config, state) =>
    renderShell(
      c,
      <div class='mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-16'>
        <BackupsView content={content.backups} data={state.data} />
      </div>,
      { mount: "app", page: "admin-backups", meta: { title: content.backups.title, robots: "noindex" } },
      { status: state.data.failed ? 503 : 200 },
    ),
});
