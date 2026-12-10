import { defineAuthRelyingRoutes } from "@y-core/forge/auth/relying";
import { get, route } from "@y-core/forge/router";

/** The sign-in, popup sign-in, callback, step-up and sign-out routes forge's relying half mounts. */
export const authRelyingRouteMap = defineAuthRelyingRoutes("/auth");

/** This slice's own page under `/auth`, which sends the visitor to their account on the auth host. */
export const authPageRouteMap = route("/auth", { account: get("/account") });

/** This app's own admin pages, gated on the client's `admin` role. */
export const adminPageRouteMap = route("/admin", { backups: { list: get("/backups") } });
