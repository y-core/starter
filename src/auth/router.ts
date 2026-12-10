import type { Forge } from "@y-core/forge/app";
import { registerAuthRelying } from "@y-core/forge/auth/relying";
import { AUTH_NAV_FILTERS, AUTH_NAV_SIGNOUT_SLOT, renderAuthNav } from "@y-core/forge/auth/web";
import { createController, listRoutePaths } from "@y-core/forge/router";

import type { AppEnv, AppNavContribution } from "../app/types";
import type { AuthRelying } from "./app/auth";
import type { AuthGuardedRoutes } from "./app/middleware";
import { accountController } from "./controllers/account";
import { backupsController } from "./controllers/backups";
import { adminPageRouteMap, authPageRouteMap, authRelyingRouteMap } from "./routes";

/** What auth's part of the global chain guards: forge's relying routes, and this slice's admin pages by path. */
export const authGuardedRoutes: AuthGuardedRoutes = { relying: authRelyingRouteMap, admin: listRoutePaths(adminPageRouteMap) };

// Local sign-out only: a global one redirects the sign-out form to the issuer, which forge's fixed
// `form-action 'self'` blocks in Chromium, leaving the parent session alive while claiming it ended.
/** Mounts forge's relying routes against the services the guards resolve through, the account redirect and the backups page. */
export function registerAuth(app: Forge<AppEnv>, relying: AuthRelying): void {
  registerAuthRelying(app, authRelyingRouteMap, { issuer: relying.issuer, services: relying.services });
  app.map(authPageRouteMap.account, accountController);
  app.map(adminPageRouteMap.backups, createController(adminPageRouteMap.backups, { actions: { list: backupsController } }));
}

/** The auth slice's Account menu on the primary navbar. */
export const authAccountNav: AppNavContribution<string> = {
  items: [
    {
      key: "account",
      label: "Account",
      items: [
        { label: "Sign in", href: "authSignin", filters: [AUTH_NAV_FILTERS.anonymous] },
        { label: "Your account", href: "account", filters: [AUTH_NAV_FILTERS.signedIn] },
        // `admin` is the grant's role on this client, so a plain member is never offered a 403.
        { label: "Backups", href: "adminBackups", filters: [AUTH_NAV_FILTERS.admin] },
        { slot: AUTH_NAV_SIGNOUT_SLOT, filters: [AUTH_NAV_FILTERS.signedIn] },
      ],
    },
  ],
  hrefs: {
    authSignin: authRelyingRouteMap.signin.href(),
    account: authPageRouteMap.account.href(),
    adminBackups: adminPageRouteMap.backups.list.href(),
  },
  // The sign-out token every page carries is minted here, making each page identity-dependent with no
  // `Vary`: add `Vary: Cookie` with any cache.
  state: renderAuthNav({ signoutPath: authRelyingRouteMap.signout.href() }),
};
