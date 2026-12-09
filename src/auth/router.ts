import type { Forge } from "@y-core/forge/app";
import {
  AUTH_NAV_FILTERS,
  AUTH_NAV_SIGNOUT_SLOT,
  renderAuthNav,
  registerAccount,
  registerAdmin,
  registerApproval,
  registerAuth as registerAuthGroup,
} from "@y-core/forge/auth/web";
import type { Approval } from "@y-core/forge/auth/web";
import { createController } from "@y-core/forge/router";

import type { AppEnv, AppNavContribution } from "../app/types";
import { createAuthWebOptions } from "./app/auth";
import type { AuthGuardedRoutes } from "./app/middleware";
import { accountController } from "./controllers/account";
import { emailChangeConfirmController, emailChangeConfirmSubmitController } from "./controllers/actions/email-change-confirm";
import { backupsController } from "./controllers/backups";
import { createWelcomeController } from "./controllers/welcome";
import { accountRouteMap, adminPageRouteMap, adminRouteMap, AUTH_APPROVAL_PATH, authPageRouteMap, authRouteMap, authWebPaths } from "./routes";

/** What auth's part of the global chain guards: forge's route groups, and this slice's own pages by path. */
export const authGuardedRoutes: AuthGuardedRoutes = {
  groups: { auth: authRouteMap, account: accountRouteMap, admin: { ...adminRouteMap, ...adminPageRouteMap } },
  paths: authWebPaths,
  web: createAuthWebOptions(authWebPaths, authPageRouteMap.account.href()),
  approval: AUTH_APPROVAL_PATH,
  welcome: authPageRouteMap.welcome.href(),
  account: authPageRouteMap.account.href(),
  emailConfirm: authPageRouteMap.authEmailConfirm.href(),
};

/** Mounts the auth slice's own pages, forge's auth, account and admin groups and the approval prompt. */
export function registerAuth(app: Forge<AppEnv>, approval: Approval<AppEnv>): void {
  const authWebOptions = authGuardedRoutes.web;
  app.map(
    authPageRouteMap,
    createController(authPageRouteMap, {
      actions: {
        authEmailConfirm: emailChangeConfirmController,
        authEmailConfirmSubmit: emailChangeConfirmSubmitController,
        account: accountController,
        welcome: createWelcomeController(authWebOptions),
      },
    }),
  );
  registerAuthGroup(app, authRouteMap, authWebOptions);
  registerAccount(app, accountRouteMap, authWebOptions);
  registerAdmin(app, adminRouteMap, authWebOptions);
  app.map(adminPageRouteMap.backups, createController(adminPageRouteMap.backups, { actions: { list: backupsController } }));
  registerApproval(app, approval);
}

/** The auth slice's Account menu on the primary navbar. */
export const authAccountNav: AppNavContribution<string> = {
  items: [
    {
      key: "account",
      // Naming a second factor here would advertise one `SECOND_FACTOR_REQUIREMENTS` may have switched
      // off, so the entries name only the pages every deployment serves.
      label: "Account",
      items: [
        { label: "Sign in", href: "authSignin", filters: [AUTH_NAV_FILTERS.anonymous] },
        { label: "Sign up", href: "authSignup", filters: [AUTH_NAV_FILTERS.anonymous] },
        { label: "Your account", href: "account", filters: [AUTH_NAV_FILTERS.signedIn] },
        // The admin token rather than the signed-in one: the users list is behind `requireAdmin`,
        // so offering it to an ordinary member links to a 403.
        { label: "Users", href: "adminUsers", filters: [AUTH_NAV_FILTERS.admin] },
        { label: "Backups", href: "adminBackups", filters: [AUTH_NAV_FILTERS.admin] },
        { slot: AUTH_NAV_SIGNOUT_SLOT, filters: [AUTH_NAV_FILTERS.signedIn] },
      ],
    },
  ],
  hrefs: {
    authSignin: authWebPaths.auth.signin(),
    authSignup: authWebPaths.auth.signup(),
    account: authPageRouteMap.account.href(),
    adminUsers: authWebPaths.admin.users.list(),
    adminBackups: adminPageRouteMap.backups.list.href(),
  },
  // The sign-out token every page carries is minted here, making each page identity-dependent with no
  // `Vary`: add `Vary: Cookie` with any cache.
  state: renderAuthNav({ signoutPath: authWebPaths.auth.signout() }),
};
