import { AUTH_NAV_FILTERS } from "@y-core/forge/auth/web";
import type { AppContext } from "@y-core/forge/context";
import { sanitizeRedirectPath } from "@y-core/forge/http";
import type { NavState, NavStateResolver } from "@y-core/forge/ui/chrome";

import { notFoundCtx } from "../../app/context";
import type { AppEnv } from "../../app/types";
import { RETURN_TO_PARAM } from "../app/auth";
import type { AuthKit } from "../app/auth";
import { content } from "../model/auth.content";
import { authRelyingRouteMap } from "../routes";
import { authLinkSlot } from "../views/auth-link-slot";

/** The keys the Account menu's per-request slots are filled under. */
export const AUTH_MENU_SLOTS = { signin: "auth-signin", signup: "auth-signup" } as const;

const authRelyingPaths: ReadonlySet<string> = new Set(Object.values(authRelyingRouteMap).map((relyingRoute) => relyingRoute.href()));

/** The kit's nav state, plus an anonymous visitor's sign-in and sign-up links, which return to the page they are viewing, or to `/` from a 404 or an auth route. */
export function createAuthMenuState(kit: AuthKit): NavStateResolver<AppContext<AppEnv>, NavState> {
  return async (c) => {
    const identity = await kit.nav(c);
    if (!identity.activeFilters.includes(AUTH_NAV_FILTERS.anonymous)) return identity;
    const next = signInReturnPath(c);
    const searchParams = { [RETURN_TO_PARAM]: next };
    return {
      activeFilters: identity.activeFilters,
      slots: {
        ...identity.slots,
        [AUTH_MENU_SLOTS.signin]: authLinkSlot(authRelyingRouteMap.signin.href(null, { searchParams }), content.menu.signin, "auth-signin"),
        [AUTH_MENU_SLOTS.signup]: authLinkSlot(authRelyingRouteMap.signup.href(null, { searchParams }), content.menu.signup, "auth-signup"),
      },
    };
  };
}

function signInReturnPath(c: AppContext<AppEnv>): string {
  if (notFoundCtx.getOptional(c) === true || authRelyingPaths.has(c.url.pathname)) return "/";
  return sanitizeRedirectPath(`${c.url.pathname}${c.url.search}`, "/");
}
