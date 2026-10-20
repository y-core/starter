/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { CoreIcon } from "@assets";
import { definePage, type Forge } from "@y-core/forge/app";
import { kvLogChannel } from "@y-core/forge/logging";
import { loadLogViewer } from "@y-core/forge/logging/viewer";
import { createController } from "@y-core/forge/router";

import type { AppConfig, AppEnv } from "../app/types";
import { logsRoutes } from "../routes";
import type { PrimaryNav } from "../views/nav";

// Open to every request, because the route carries no auth guard and only `forge cf dev` builds mount it.
/** The log viewer, whose loader returns a rendered `Response` for every path, so the view passes it straight through. */
export const logsController = definePage<AppEnv, AppConfig, Response>({
  loader: (c, _config) =>
    loadLogViewer(c, { channel: (cc) => kvLogChannel(cc.env.LOGS_KV), access: () => true, icon: CoreIcon, basePath: logsRoutes.logs.href() }),
  view: (_c, _cfg, state) => state.data,
});

/** Mounts the log viewer at `/logs` and links it from the navbar. */
export function mountLogViewer(app: Forge<AppEnv>, nav: PrimaryNav): void {
  app.map(logsRoutes, createController(logsRoutes, { actions: { logs: logsController } }));
  nav.contribute({ items: [{ label: "Logs", href: "logs" }], hrefs: { logs: logsRoutes.logs.href() } });
}
