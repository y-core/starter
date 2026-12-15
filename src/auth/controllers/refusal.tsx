/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";

import { routes } from "../../routes";
import { RETURN_TO_PARAM } from "../app/auth";
import type { AuthRefusalPages } from "../app/middleware";
import { content } from "../model/auth.content";
import { authRelyingRouteMap } from "../routes";
import { AuthRefusalView } from "../views/refusal";
import { AuthStepUpView } from "../views/step-up";

/** The pages auth's guards answer with: 403 for a visitor without the `admin` role, linking to `accountUrl`, 503 while the auth host is out of reach, and 403 linking a stale step-up to the auth host and back to `next`. */
export function createAuthRefusalPages(accountUrl: string): AuthRefusalPages {
  return {
    forbidden: (c) =>
      renderShell(
        c,
        <AuthRefusalView content={content.forbidden} actionHref={accountUrl} actionRef='admin-forbidden-account' />,
        { mount: "app", page: "admin-forbidden", meta: { title: content.forbidden.title, robots: "noindex" } },
        { status: 403 },
      ),
    unavailable: (c) =>
      renderShell(
        c,
        <AuthRefusalView content={content.unavailable} actionHref={routes.home.href()} actionRef='auth-unavailable-home' />,
        { mount: "app", page: "auth-unavailable", meta: { title: content.unavailable.title, robots: "noindex" } },
        { status: 503 },
      ),
    stepUp: (c, next) =>
      renderShell(
        c,
        <AuthStepUpView
          content={content.stepUp}
          stepUpHref={authRelyingRouteMap.stepUp.href(null, { searchParams: { [RETURN_TO_PARAM]: next } })}
        />,
        { mount: "app", page: "auth-step-up", meta: { title: content.stepUp.title, robots: "noindex" } },
        { status: 403 },
      ),
  };
}
