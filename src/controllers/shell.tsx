/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import type { PageShell } from "@y-core/forge/app";

import { configStore } from "../app/config";
import { renderContext } from "../app/context";
import type { AppEnv, AppPrimaryNav } from "../app/types";
import { routes } from "../routes";
import { Layout } from "../views/layout";

/** Creates the one document shell this app registers, wrapping every mount's content in the site chrome. */
export function createAppShell(primaryNav: AppPrimaryNav): PageShell<AppEnv> {
  return async (c, content, slot) => (
    <Layout
      ctx={await renderContext(c, configStore.get(c.env), primaryNav)}
      meta={slot.meta}
      primaryNav={primaryNav}
      homeHref={routes.home.href()}
      contentOwnsMain={slot.mount === "auth"}>
      {content}
    </Layout>
  );
}
