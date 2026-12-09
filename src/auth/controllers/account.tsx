/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { createSecurityEventStore } from "@y-core/forge/auth";
import { authCtx } from "@y-core/forge/auth/web";
import { issueCsrfToken } from "@y-core/forge/form";

import { definePage } from "../../app/handlers";
import { database } from "../../db/mod";
import { resolveAuthRequestServices } from "../app/auth";
import { authPageRouteMap, authWebPaths } from "../routes";
import { AccountView } from "../views/account";

const RECENT_EVENT_LIMIT = 20;

// Not forge's passkey list: the second factor is a switch here, and a landing page belonging to one
// factor breaks the moment `SECOND_FACTOR_REQUIREMENTS` stops naming it.
export const accountController = definePage(authPageRouteMap.account, {
  cache: "no-store",
  loader: async (c, _config) => {
    const signoutPath = authWebPaths.auth.signout();
    // `requireAuth` runs ahead of this route and publishes the identity it established, so the
    // address costs no read of its own; the dates are not on it, and are read from the store.
    const identity = authCtx.get(c);
    const services = await resolveAuthRequestServices(c);
    const found = await services.users.findById(identity.userId);
    const user = found.ok ? found.data : null;
    const events = await createSecurityEventStore(database.client(c)).listByUser(identity.userId, { limit: RECENT_EVENT_LIMIT });
    if (!events.ok) return new Response("Service Unavailable", { status: 503 });
    return {
      email: identity.email,
      emailVerifiedAt: user?.emailVerifiedAt ?? null,
      createdAt: user?.createdAt ?? null,
      factorsPath: authWebPaths.account.factors(),
      emailChangePath: authWebPaths.account.emailChange(),
      sessionsPath: authWebPaths.account.sessions(),
      // Only a mandatory kind is certain to be held here, since `requireEnrollment` ran ahead of this
      // route; an optional one would cost the factor read the trigger below defers.
      totpReplacePath: services.factors.mandatory.includes("totp-app") ? authWebPaths.account.totpReplace() : null,
      signoutPath,
      // Minted for the path it posts to, never borrowed from the page's own: the CSRF policy binds
      // a token to one path, so a shared one is a guaranteed 403.
      signoutToken: await issueCsrfToken(c, signoutPath),
      events: events.data,
    };
  },
  view: (c, _config, state) =>
    renderShell(
      c,
      <div class='mx-auto flex w-full max-w-xl flex-col gap-8 px-6 py-16'>
        <AccountView {...state.data} />
      </div>,
      { mount: "app", page: "account", meta: { title: "Your account", robots: "noindex" } },
    ),
});
