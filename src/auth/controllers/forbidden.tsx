/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import type { AppContext } from "@y-core/forge/context";

import type { AppEnv } from "../../app/types";
import { content } from "../model/auth.content";
import { authPageRouteMap } from "../routes";
import { AdminForbiddenView } from "../views/forbidden";

/** The answer `require-admin` gives a signed-in non-administrator, answered through the auth groups' `onRefuse`. */
export function adminForbiddenController(c: AppContext<AppEnv>): Promise<Response> {
  return renderShell(
    c,
    <AdminForbiddenView content={content.forbidden} accountPath={authPageRouteMap.account.href()} />,
    { mount: "app", page: "admin-forbidden", meta: { title: content.forbidden.title, robots: "noindex" } },
    { status: 403 },
  );
}
