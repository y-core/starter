/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";

import { definePage } from "../../app/handlers";
import { readDials } from "../model/dials";
import { showcaseRouteMap } from "../routes";
import { CustomizeContent } from "../views/customize";

/** The theme customizer page, rendered inside this app's shell from the dials its URL carries. */
export const themeController = definePage(showcaseRouteMap.theme, {
  loader: (c) => ({ dials: readDials(c.url.searchParams) }),
  view: (c, _config, state) =>
    renderShell(c, <CustomizeContent data={state.data} />, { mount: "showcase", page: "theme", meta: { title: "Theme", robots: "noindex" } }),
});
