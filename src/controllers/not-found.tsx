/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import type { AppContext } from "@y-core/forge/context";

import { notFoundCtx } from "../app/context";
import type { AppEnv } from "../app/types";
import { routes } from "../routes";
import { NotFoundView } from "../views/not-found";

/** The one answer to an unmatched URL, passed to `createApp` as `notFound`. */
export function notFoundController(context: AppContext<AppEnv>, _config: unknown): Promise<Response> {
  notFoundCtx.set(context, true);
  return renderShell(
    context,
    <NotFoundView homeHref={routes.home.href()} />,
    { mount: "app", page: "not-found", meta: { title: "Page not found", robots: "noindex" } },
    { status: 404 },
  );
}
