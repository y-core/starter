import { accountRoutes, adminRoutes, authPaths, authRoutes } from "@y-core/forge/auth/web";
import type { AuthWebPaths } from "@y-core/forge/auth/web";
import { get, post, route } from "@y-core/forge/router";

export const AUTH_APPROVAL_PATH = "/auth/approve";

export const authPageRouteMap = route({
  authEmailConfirm: get("/auth/email-change/confirm"),
  authEmailConfirmSubmit: post("/auth/email-change/confirm"),
  account: get("/account"),
  welcome: get("/welcome"),
});

export const authRouteMap = authRoutes("/auth");
export const accountRouteMap = accountRoutes("/account");
const ADMIN_PATH = "/admin";

export const adminRouteMap = adminRoutes(ADMIN_PATH);

/** This app's own admin pages, which `authGuardGroups` guards as forge's `admin.users` group. */
export const adminPageRouteMap = route(ADMIN_PATH, { backups: { list: get("/backups") } });

/** Href builders for the mounted auth, account and admin route groups, so no path literal is written twice. */
export const authWebPaths: AuthWebPaths = { auth: authPaths(authRouteMap), account: authPaths(accountRouteMap), admin: authPaths(adminRouteMap) };
