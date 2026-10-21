/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { hxAttrs, SWAP } from "@y-core/forge/render/htmx";
import type { FC } from "@y-core/forge/render/jsx";
import { FormField, Textarea } from "@y-core/forge/ui/core";

import type { MarkdownDemoData } from "../model/types";
import { showcaseRouteMap } from "../routes";
import { CatalogPanel } from "./components";

/** The element the preview action's fragment replaces the contents of. @public */
export const SHOW_MARKDOWN_PREVIEW_ID = "show-markdown-preview";

const PREVIEW_CLASS =
  "min-w-0 space-y-4 rounded-xl border border-border bg-background p-4 text-sm text-foreground [&_.callout]:space-y-2 [&_.callout]:rounded-lg [&_.callout]:border-s-4 [&_.callout]:p-4 [&_.callout-note]:border-status-info-border [&_.callout-note]:bg-status-info-subtle [&_.callout-note]:text-status-info-subtle-foreground [&_.callout-tip]:border-status-success-border [&_.callout-tip]:bg-status-success-subtle [&_.callout-tip]:text-status-success-subtle-foreground [&_.callout-title]:font-semibold [&_.callout-warning]:border-status-warning-border [&_.callout-warning]:bg-status-warning-subtle [&_.callout-warning]:text-status-warning-subtle-foreground [&_.wiki-link]:text-primary [&_.wiki-link]:underline [&_h1]:text-2xl [&_h1]:text-balance [&_h1]:font-bold [&_h2]:text-xl [&_h2]:text-balance [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:ps-6 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_svg]:h-auto [&_svg]:max-w-full [&_table]:w-full [&_table]:border-collapse [&_ul]:list-disc [&_ul]:ps-6";

/** The markdown page body: a source editor that posts on input, beside the preview it refreshes. @public */
export const MarkdownDemo: FC<{ data: MarkdownDemoData }> = ({ data }) => (
  <main id='main-content' class='mx-auto max-w-5xl min-w-0 flex-1 space-y-6 px-6 py-10 lg:px-10'>
    <h1 class='text-3xl font-bold text-balance text-foreground'>Markdown</h1>
    <CatalogPanel
      id='markdown-preview'
      title='Live preview'
      description='The server renders each edit through an allowlist, with callouts, wiki links to showcase pages and sanitised SVG fences.'>
      <div class='grid gap-6 lg:grid-cols-2'>
        <FormField name='source'>
          <FormField.Label name='source'>Markdown source</FormField.Label>
          <Textarea
            name='source'
            rows={18}
            class='font-mono text-xs'
            field={{ name: "source" }}
            {...hxAttrs({
              post: showcaseRouteMap.api.markdownPreview.href(),
              target: `#${SHOW_MARKDOWN_PREVIEW_ID}`,
              swap: SWAP.innerHtml,
              trigger: "input changed delay:300ms",
            })}>
            {data.source}
          </Textarea>
        </FormField>
        <div id={SHOW_MARKDOWN_PREVIEW_ID} class={PREVIEW_CLASS}>
          {data.preview}
        </div>
      </div>
    </CatalogPanel>
  </main>
);
