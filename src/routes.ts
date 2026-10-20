import { get, route } from "@y-core/forge/router";

export const routes = route({ health: get("/api/health"), home: get("/") });

/** The log viewer's path, which only a `forge cf dev` build mounts and links. */
export const logsRoutes = route({ logs: get("/logs") });
