/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";

import { routes } from "../../routes";
import type { AuthRefusalPages } from "../app/middleware";
import { content } from "../model/auth.content";
import { AuthRefusalView } from "../views/refusal";

/** The pages auth's guards answer with: 403 for a visitor without the `admin` role, linking to `accountUrl`, and 503 while the auth host is out of reach. */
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
  };
}
