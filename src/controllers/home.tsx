/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import type { ContributionSlots } from "@y-core/forge/app";
import type { AppContext as ForgeAppContext } from "@y-core/forge/context";
import type { JSXNode } from "@y-core/forge/render/jsx";

import { definePage } from "../app/handlers";
import type { AppConfig, AppEnv } from "../app/types";
import { content } from "../model/home.content";
import { site } from "../model/site.content";
import type { HeroCta } from "../model/types";
import { routes } from "../routes";
import { HomeView } from "../views/home";

/** What one feature adds to the home page: hero calls to action, and a section rendered per request. @public */
export interface HomeContribution {
  ctas: readonly HeroCta[];
  section: (c: ForgeAppContext<AppEnv>, config: AppConfig) => Promise<JSXNode>;
}

/** The home page, a plain hero until a contribution adds calls to action and sections. */
export function createHomeController(slots: ContributionSlots<{ home: HomeContribution }>) {
  return definePage(routes.home, {
    cache: "no-store",
    loader: async (c, config) => {
      const contributions = slots.contributions("home");
      const sections = await Promise.all(contributions.map((contribution) => contribution.section(c, config)));
      return { content, ctas: contributions.flatMap((contribution) => contribution.ctas), sections };
    },
    // `site.title` rather than a page title: `documentTitle` leaves the site's own name uncomposed.
    view: (c, _cfg, state) =>
      renderShell(c, <HomeView content={state.data.content} ctas={state.data.ctas} sections={state.data.sections} />, {
        mount: "app",
        page: "home",
        meta: { title: site.title },
      }),
  });
}
