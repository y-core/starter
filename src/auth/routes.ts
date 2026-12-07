import { defineAccountRoutes, defineAdminRoutes, createAuthPaths, defineAuthRoutes } from "@y-core/forge/auth/web";
import type { AuthWebPaths } from "@y-core/forge/auth/web";
import { get, post, route } from "@y-core/forge/router";

export const AUTH_APPROVAL_PATH = "/auth/approve";

export const authPageRouteMap = route({
  authEmailConfirm: get("/auth/email-change/confirm"),
  authEmailConfirmSubmit: post("/auth/email-change/confirm"),
  account: get("/account"),
  welcome: get("/welcome"),
});

export const authRouteMap = defineAuthRoutes("/auth");
export const accountRouteMap = defineAccountRoutes("/account");
const ADMIN_PATH = "/admin";

export const adminRouteMap = defineAdminRoutes(ADMIN_PATH);

/** This app's own admin pages, which `authGuardGroups` guards as forge's `admin.users` group. */
export const adminPageRouteMap = route(ADMIN_PATH, { backups: { list: get("/backups") } });

/** Href builders for the mounted auth, account and admin route groups, so no path literal is written twice. */
export const authWebPaths: AuthWebPaths = {
  auth: createAuthPaths(authRouteMap),
  account: createAuthPaths(accountRouteMap),
  admin: createAuthPaths(adminRouteMap),
};
