/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { CoreIcon } from "@assets";
import type { Forge } from "@y-core/forge/app";
import { createKvLogChannel } from "@y-core/forge/logging";
import { loadLogViewer } from "@y-core/forge/logging/viewer";
import { createController } from "@y-core/forge/router";

import { definePage } from "../app/handlers";
import type { AppEnv, AppNavContribution } from "../app/types";
import { logsRoutes } from "../routes";

// Open to every request, because the route carries no auth guard and only `forge cf dev` builds mount it.
/** The log viewer, whose loader returns a rendered `Response` for every path, so the view passes it straight through. */
export const logsController = definePage(logsRoutes.logs, {
  loader: (c, _config) =>
    loadLogViewer(c, { channel: (cc) => createKvLogChannel(cc.env.LOGS_KV), access: () => true, icon: CoreIcon, basePath: logsRoutes.logs.href() }),
  view: (_c, _cfg, state) => state.data,
});

/** Mounts the log viewer at `/logs`. */
export function mountLogViewer(app: Forge<AppEnv>): void {
  app.map(logsRoutes, createController(logsRoutes, { actions: { logs: logsController } }));
}

/** The navbar link to the log viewer. */
export const logsNav: AppNavContribution<"logs"> = { items: [{ label: "Logs", href: "logs" }], hrefs: { logs: logsRoutes.logs.href() } };
