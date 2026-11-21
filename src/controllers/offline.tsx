/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";

import { definePage } from "../app/handlers";
import { routes } from "../routes";
import { OfflineView } from "../views/offline";

/** The offline page the service worker precaches and serves when a navigation fails. */
export const offlineController = definePage(routes.offline, {
  cache: "no-store",
  view: (c) =>
    renderShell(c, <OfflineView homeHref={routes.home.href()} />, { mount: "app", page: "offline", meta: { title: "Offline", robots: "noindex" } }),
});
