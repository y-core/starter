import type { Forge } from "@y-core/forge/app";
import { AUTH_NAV_ACCOUNT_SLOT, AUTH_NAV_FILTERS, AUTH_NAV_SIGNOUT_SLOT } from "@y-core/forge/auth/web";
import { createController } from "@y-core/forge/router";

import type { AppEnv, AppNavContribution } from "../app/types";
import type { AuthKit } from "./app/auth";
import { backupsController } from "./controllers/backups";
import { adminPageRouteMap, authRelyingRouteMap } from "./routes";

/** Mounts the kit's relying routes, signing out globally, and the backups page. */
export function registerAuth(app: Forge<AppEnv>, kit: AuthKit): void {
  kit.register(app);
  app.map(adminPageRouteMap.backups, createController(adminPageRouteMap.backups, { actions: { list: backupsController } }));
}

/** The auth slice's Account menu on the primary navbar, whose account link and sign-out the kit's `nav` renders. */
export function createAuthAccountNav(kit: AuthKit): AppNavContribution<string> {
  return {
    items: [
      {
        key: "account",
        label: "Account",
        items: [
          { label: "Sign in", href: "authSignin", filters: [AUTH_NAV_FILTERS.anonymous] },
          { slot: AUTH_NAV_ACCOUNT_SLOT, filters: [AUTH_NAV_FILTERS.signedIn] },
          // `admin` is the grant's role on this client, so a plain member is never offered a 403.
          { label: "Backups", href: "adminBackups", filters: [AUTH_NAV_FILTERS.admin] },
          { slot: AUTH_NAV_SIGNOUT_SLOT, filters: [AUTH_NAV_FILTERS.signedIn] },
        ],
      },
    ],
    hrefs: { authSignin: authRelyingRouteMap.signin.href(), adminBackups: adminPageRouteMap.backups.list.href() },
    // The sign-out token every page carries is minted here, making each page identity-dependent with no
    // `Vary`: add `Vary: Cookie` with any cache.
    state: kit.nav,
  };
}
