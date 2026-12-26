import type { Forge } from "@y-core/forge/app";
import { AUTH_NAV_ACCOUNT_SLOT, AUTH_NAV_FILTERS, AUTH_NAV_SIGNOUT_SLOT } from "@y-core/forge/auth/web";
import { createController, createMiddleware } from "@y-core/forge/router";
import { validateR2Binding } from "@y-core/forge/storage/r2";

import type { AppEnv, AppNavContribution } from "../app/types";
import type { AuthKit } from "./app/auth";
import { backupsController } from "./controllers/backups";
import { AUTH_MENU_SLOTS, createAuthMenuState } from "./controllers/menu";
import { adminPageRouteMap } from "./routes";

export function registerAuth(app: Forge<AppEnv>, kit: AuthKit): void {
  kit.register(app);
  const backups = createController(adminPageRouteMap.backups, {
    middleware: createMiddleware(validateR2Binding("BACKUPS")),
    actions: { list: backupsController },
  });
  app.map(adminPageRouteMap.backups, backups);
}

export function createAuthAccountNav(kit: AuthKit): AppNavContribution<string> {
  return {
    items: [
      {
        key: "account",
        label: "Account",
        items: [
          { slot: AUTH_MENU_SLOTS.signin, filters: [AUTH_NAV_FILTERS.anonymous] },
          { slot: AUTH_MENU_SLOTS.signup, filters: [AUTH_NAV_FILTERS.anonymous] },
          { slot: AUTH_NAV_ACCOUNT_SLOT, filters: [AUTH_NAV_FILTERS.signedIn] },
          // `admin` is the grant's role on this client, so a plain member is never offered a 403.
          { label: "Backups", href: "adminBackups", filters: [AUTH_NAV_FILTERS.admin] },
          { slot: AUTH_NAV_SIGNOUT_SLOT, filters: [AUTH_NAV_FILTERS.signedIn] },
        ],
      },
    ],
    hrefs: { adminBackups: adminPageRouteMap.backups.list.href() },
    // The sign-out token every page carries and the sign-in links' return-to are minted here, making each page
    // identity- and URL-dependent with no `Vary`: add `Vary: Cookie` with any cache.
    state: createAuthMenuState(kit),
  };
}
