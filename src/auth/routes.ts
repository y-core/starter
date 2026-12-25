import { defineAuthRelyingRoutes } from "@y-core/forge/auth/relying";
import { get, route } from "@y-core/forge/router";

export const authRelyingRouteMap = defineAuthRelyingRoutes("/auth");

export const adminPageRouteMap = route("/admin", { backups: { list: get("/backups") } });
