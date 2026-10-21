/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { defineAction, definePage, renderShell } from "@y-core/forge/app";
import { fragmentResponse } from "@y-core/forge/http";
import { createMiddleware } from "@y-core/forge/router";
import { crossOriginProtection, requireFormContentType } from "@y-core/forge/security";

import type { AppConfig, AppEnv } from "../../app/types";
import { MARKDOWN_SAMPLE, MarkdownPreviewSchema, renderShowcaseMarkdown } from "../model/markdown";
import type { MarkdownDemoData, WikiPages } from "../model/types";
import { showcaseRouteMap } from "../routes";
import { MarkdownDemo } from "../views/markdown-demo";

const WIKI_PAGES: WikiPages = {
  components: showcaseRouteMap.index.href(),
  "theme customiser": showcaseRouteMap.theme.href(),
  markdown: showcaseRouteMap.markdown.href(),
};

/** The markdown page, opening its editor on the sample and its preview on the sample's rendering. */
export const markdownController = definePage<AppEnv, AppConfig, MarkdownDemoData>({
  loader: () => ({ source: MARKDOWN_SAMPLE, preview: renderShowcaseMarkdown(MARKDOWN_SAMPLE, WIKI_PAGES) }),
  view: (c, _config, state) =>
    renderShell(c, <MarkdownDemo data={state.data} />, { mount: "showcase", page: "markdown", meta: { title: "Markdown", robots: "noindex" } }),
});

/** The markdown page's preview action, answering the posted source rendered as a fragment. */
export function createMarkdownPreviewController() {
  return {
    middleware: createMiddleware(requireFormContentType(), crossOriginProtection()),
    handler: defineAction<typeof MarkdownPreviewSchema, AppEnv, AppConfig>({
      schema: MarkdownPreviewSchema,
      handle: (data) => fragmentResponse(renderShowcaseMarkdown(data.source, WIKI_PAGES)),
    }),
  };
}
