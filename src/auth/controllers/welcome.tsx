/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { resolveAuthView, SigninView } from "@y-core/forge/auth/web";
import type { AuthWebOptions } from "@y-core/forge/auth/web";

import { definePage } from "../../app/handlers";
import type { AppEnv } from "../../app/types";
import { authPageRouteMap } from "../routes";

/** Forge's own sign-in card, with its paths and its path-bound token, on a route this app owns. */
export function createWelcomeController(authWebOptions: AuthWebOptions<AppEnv>) {
  return definePage(authPageRouteMap.welcome, {
    cache: "no-store",
    loader: async (c, _config) => ({ signin: await resolveAuthView(c, authWebOptions, { name: "signin" }) }),
    view: (c, _config, state) => {
      const { signin } = state.data;
      if (!signin.ok) return signin.error;
      return renderShell(
        c,
        <div class='mx-auto flex w-full max-w-xl flex-col gap-8 px-6 py-16'>
          <h1 class='font-serif text-3xl font-semibold text-balance'>Welcome back</h1>
          <SigninView {...signin.data.props} class='max-w-none' level={2} />
        </div>,
        { mount: "app", page: "welcome", meta: { title: "Welcome back", robots: "noindex" } },
        { status: signin.data.status ?? 200 },
      );
    },
  });
}
