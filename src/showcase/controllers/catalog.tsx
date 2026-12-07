/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { issueCsrfToken } from "@y-core/forge/form";
import { createRedirectResponse } from "@y-core/forge/http";
import { createFlash } from "@y-core/forge/ui/server";
import { v } from "@y-core/forge/validation";

import { resolveCsrfRing } from "../../app/config";
import { defineAction, definePage } from "../../app/handlers";
import type { AppEnv } from "../../app/types";
import { SHOWCASE_PATHS } from "../model/paths";
import { FLASH_REDIRECT } from "../model/showcase.content";
import { loadTurnstileOptions } from "../model/turnstile";
import { showcaseRouteMap } from "../routes";
import { SHOWCASE_PAGES, ShowcaseContent } from "../views/components";
import type { ShowcasePage } from "../views/types";

const showcaseFlash = createFlash<AppEnv>({ ring: resolveCsrfRing, name: "show-flash", path: SHOWCASE_PATHS.index });

/** The action each catalog page's one state-changing form posts to. */
const PAGE_ACTIONS: Partial<Record<ShowcasePage, string>> = {
  htmx: showcaseRouteMap.api.flash.href(),
  turnstile: showcaseRouteMap.api.turnstileVerify.href(),
};

/** Creates the controller for one catalog page, rendered inside this app's shell with any flash the last redirect left and a token for its form. */
export function createCatalogController(page: ShowcasePage) {
  const action = PAGE_ACTIONS[page];
  return definePage(showcaseRouteMap[page], {
    loader: async (c) => ({
      turnstile: loadTurnstileOptions(c.url.searchParams),
      flash: await showcaseFlash.get(c),
      csrfToken: action === undefined ? undefined : await issueCsrfToken(c, action),
    }),
    view: (c, _config, state) =>
      renderShell(c, <ShowcaseContent data={state.data} page={page} />, {
        mount: "showcase",
        page,
        meta: { title: SHOWCASE_PAGES[page].label, robots: "noindex" },
      }),
  });
}

/** The Flash band's form action: writes one message with `createFlash`, then redirects to the band that reads it. */
export function createFlashController() {
  return defineAction(showcaseRouteMap.api.flash, {
    schema: v.strictObject({}),
    handle: async (_data, c) => {
      await showcaseFlash.success(c, FLASH_REDIRECT.message);
      return createRedirectResponse(`${showcaseRouteMap.htmx.href()}#flash`, 303);
    },
  });
}
