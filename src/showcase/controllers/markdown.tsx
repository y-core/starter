/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { defineAction, definePage, renderShell } from "@y-core/forge/app";
import { fragmentResponse } from "@y-core/forge/http";
import { renderToString } from "@y-core/forge/render/jsx";
import { createMiddleware } from "@y-core/forge/router";
import { crossOriginProtection, requireFormContentType } from "@y-core/forge/security";
import { Alert } from "@y-core/forge/ui/core";

import type { AppConfig, AppEnv } from "../../app/types";
import {
  MARKDOWN_SAMPLE,
  MARKDOWN_TASK_SAMPLE,
  MarkdownPreviewSchema,
  MarkdownTasksSchema,
  renderShowcaseMarkdown,
  renderShowcaseTasks,
  tickShowcaseTasks,
} from "../model/markdown";
import type { MarkdownDemoData, WikiPages } from "../model/types";
import { showcaseRouteMap } from "../routes";
import { MarkdownDemo, MarkdownTasksFields } from "../views/markdown-demo";

const WIKI_PAGES: WikiPages = {
  components: showcaseRouteMap.index.href(),
  "theme customiser": showcaseRouteMap.theme.href(),
  markdown: showcaseRouteMap.markdown.href(),
};

/** The markdown page, opening its editor on the sample and its preview on the sample's rendering, and its task form on the task sample. */
export const markdownController = definePage<AppEnv, AppConfig, MarkdownDemoData>({
  loader: () => ({
    source: MARKDOWN_SAMPLE,
    preview: renderShowcaseMarkdown(MARKDOWN_SAMPLE, WIKI_PAGES),
    tasks: renderShowcaseTasks(MARKDOWN_TASK_SAMPLE, WIKI_PAGES),
    pages: WIKI_PAGES,
  }),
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

/** The markdown page's task action, answering the source with the posted boxes ticked, or 409 naming the lines that hold no box. */
export function createMarkdownTasksController() {
  return {
    middleware: createMiddleware(requireFormContentType(), crossOriginProtection()),
    handler: defineAction<typeof MarkdownTasksSchema, AppEnv, AppConfig>({
      schema: MarkdownTasksSchema,
      handle: async (data) => {
        const ticked = tickShowcaseTasks(data.source, data.task);
        if (ticked.ok) return fragmentResponse(await renderToString(<MarkdownTasksFields tasks={renderShowcaseTasks(ticked.data, WIKI_PAGES)} />));
        const body = await renderToString(
          <>
            <Alert tone='destructive'>
              <Alert.Description>No task box on line {ticked.error.join(", ")}.</Alert.Description>
            </Alert>
            <MarkdownTasksFields tasks={renderShowcaseTasks(data.source, WIKI_PAGES)} />
          </>,
        );
        return fragmentResponse(body, 409);
      },
    }),
  };
}
