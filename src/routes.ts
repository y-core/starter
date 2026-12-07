import { get, route } from "@y-core/forge/router";
import { SITEMAP_PATH } from "@y-core/forge/site";

import { OFFLINE_PATH } from "./model/offline";

export const routes = route({
  health: get("/api/health"),
  healthDeep: get("/api/health/deep"),
  home: get("/"),
  offline: get(OFFLINE_PATH),
  robots: get("/robots.txt"),
  sitemap: get(SITEMAP_PATH),
});

/** The log viewer's path, which only a `forge cf dev` build mounts and links. */
export const logsRoutes = route({ logs: get("/logs") });
