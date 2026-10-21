/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { definePage, renderShell } from "@y-core/forge/app";

import type { AppConfig, AppEnv } from "../app/types";
import { OfflineView } from "../views/offline";

/** The offline page the service worker precaches and serves when a navigation fails. */
export const offlineController = definePage<AppEnv, AppConfig>({
  cache: "no-store",
  view: (c) => renderShell(c, <OfflineView />, { mount: "app", page: "offline", meta: { title: "Offline", robots: "noindex" } }),
});
