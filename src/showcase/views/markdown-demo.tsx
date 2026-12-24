/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { createHxAttrs, SWAP } from "@y-core/forge/render/htmx";
import type { FC } from "@y-core/forge/render/jsx";
import { cn, FormField, Separator, Textarea, Toggle } from "@y-core/forge/ui/core";
import { Resumable } from "@y-core/forge/ui/server";

import {
  MARKDOWN_VIEWPORT_HOST_REF,
  MARKDOWN_VIEWPORT_HTML_REF,
  MARKDOWN_VIEWPORT_PAGES_ATTR,
  MARKDOWN_VIEWPORT_STYLED_REF,
  MARKDOWN_VIEWPORT_REF,
  MARKDOWN_VIEWPORT_SAVED_REF,
  MARKDOWN_VIEWPORT_SCROLLER_REF,
  MARKDOWN_VIEWPORT_SOURCE_REF,
} from "../model/markdown-contract";
import { SHOWCASE_PATHS } from "../model/paths";
import { SHOW_SCOPES } from "../model/scope-contract";
import type { MarkdownDemoData, ShowcaseTaskList } from "../model/types";
import { CatalogPanel } from "./catalog";

/** The element the preview action's fragment replaces the contents of. @public */
export const SHOW_MARKDOWN_PREVIEW_ID = "show-markdown-preview";

/** The form the task action's fragment replaces the contents of. @public */
export const SHOW_MARKDOWN_TASKS_ID = "show-markdown-tasks";

/** The element the CodeMirror editor's posts replace the contents of. @public */
export const SHOW_MARKDOWN_VIEWER_ID = "show-markdown-viewer";

const renderedClass = cn(
  "markdown text-sm text-foreground [&_.callout]:space-y-2 [&_.callout]:rounded-lg [&_.callout]:border-s-4 [&_.callout]:p-4 [&_.callout-note]:border-status-info-border [&_.callout-note]:bg-status-info-subtle [&_.callout-note]:text-status-info-subtle-foreground [&_.callout-tip]:border-status-success-border [&_.callout-tip]:bg-status-success-subtle [&_.callout-tip]:text-status-success-subtle-foreground [&_.callout-title]:font-semibold [&_.callout-warning]:border-status-warning-border [&_.callout-warning]:bg-status-warning-subtle [&_.callout-warning]:text-status-warning-subtle-foreground [&_svg]:h-auto [&_svg]:max-w-full",
);

const splitClass = cn(
  "grid overflow-hidden rounded-xl border border-border bg-background lg:h-[36rem] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]",
);

const paneClass = cn("flex min-h-0 min-w-0 flex-col");

const sourceClass = cn("field-sizing-fixed min-h-0 flex-1 rounded-none border-0 font-mono text-xs lg:max-h-none lg:resize-none");

// The viewport reads these through its shadow root and ships no fallback, so an unset size renders a heading at body size.
const viewportScrollerClass = cn(
  "min-h-0 flex-1 overflow-y-auto [--md-code-font:var(--font-mono)] [--md-h1-size:1.5em] [--md-h1-weight:700] [--md-h2-size:1.3em] [--md-h2-weight:700] [--md-h3-size:1.15em] [--md-h3-weight:600] [--md-h4-size:1em] [--md-h4-weight:600] [--md-h5-size:1em] [--md-h5-weight:600] [--md-h6-size:1em] [--md-h6-weight:600]",
);

const paneHeadClass = cn(
  "flex min-h-12 w-full items-center border-b border-border bg-muted px-4 py-2 text-xs leading-normal font-medium text-muted-foreground",
);

/** The task form's contents: the source it was rendered from, the rendering with its boxes, and the tally. @public */
export const MarkdownTasksFields: FC<{ tasks: ShowcaseTaskList }> = ({ tasks }) => (
  <>
    <input type='hidden' name='source' value={tasks.source} />
    <div class={`${renderedClass} min-w-0 rounded-xl border border-border bg-background p-4`}>{tasks.rendering}</div>
    <p class='text-sm text-muted-foreground'>
      {tasks.done} of {tasks.total} done
    </p>
  </>
);

/** The markdown page body: a source editor beside the preview it refreshes, the same split over a lazily loaded CodeMirror editor, then a task list that posts each tick. @public */
export const MarkdownDemo: FC<{ data: MarkdownDemoData }> = ({ data }) => (
  <div class='mx-auto max-w-5xl min-w-0 flex-1 space-y-6 px-6 py-10 lg:px-10'>
    <h1 class='text-3xl font-bold text-balance text-foreground'>Markdown</h1>
    <CatalogPanel
      id='markdown-preview'
      title='Live preview'
      description='The server renders each edit through an allowlist, with callouts, wiki links to showcase pages and sanitized SVG fences. Enter continues a list, and Mod-B, Mod-I, Mod-E and Mod-K wrap the selection.'>
      <Resumable name={SHOW_SCOPES.markdown} class={splitClass}>
        <FormField class={`${paneClass} gap-0`}>
          <FormField.Label name='source' class={paneHeadClass}>
            Markdown source
          </FormField.Label>
          <Textarea
            name='source'
            rows={18}
            class={sourceClass}
            field={{ name: "source" }}
            data-markdown
            {...createHxAttrs({
              post: SHOWCASE_PATHS.api.markdownPreview,
              target: `#${SHOW_MARKDOWN_PREVIEW_ID}`,
              swap: SWAP.innerHtml,
              trigger: "input changed delay:300ms",
            })}>
            {data.source}
          </Textarea>
        </FormField>
        <Separator orientation='vertical' class='max-lg:hidden' />
        <div class={`${paneClass} max-lg:border-t max-lg:border-border`}>
          <p class={paneHeadClass}>Preview</p>
          <div id={SHOW_MARKDOWN_PREVIEW_ID} class={`${renderedClass} min-h-0 flex-1 overflow-y-auto p-4`}>
            {data.preview}
          </div>
        </div>
      </Resumable>
    </CatalogPanel>
    <CatalogPanel
      id='markdown-editor'
      title='CodeMirror editor'
      description='The editor arrives when this panel is first seen, hiding markdown syntax off the line the cursor is on; until then the textarea edits. Each edit posts to the same allowlist renderer as the live preview, and Show HTML swaps the editor for that rendering, read-only.'>
      <Resumable name={SHOW_SCOPES.markdownViewport} class={splitClass}>
        <div data-ref={MARKDOWN_VIEWPORT_REF} class={paneClass} {...{ [MARKDOWN_VIEWPORT_PAGES_ATTR]: JSON.stringify(data.pages) }}>
          <div class={`${paneHeadClass} justify-between gap-2`}>
            <span>Editor</span>
            <span class='flex gap-2'>
              <Toggle data-ref={MARKDOWN_VIEWPORT_STYLED_REF} size='sm' pressed disabled>
                Style markdown
              </Toggle>
              <Toggle data-ref={MARKDOWN_VIEWPORT_HTML_REF} size='sm' disabled>
                Show HTML
              </Toggle>
            </span>
          </div>
          <Textarea
            name='source'
            rows={18}
            class={sourceClass}
            aria-label='Markdown source'
            data-ref={MARKDOWN_VIEWPORT_SOURCE_REF}
            {...createHxAttrs({
              post: SHOWCASE_PATHS.api.markdownPreview,
              target: `#${SHOW_MARKDOWN_VIEWER_ID}`,
              swap: SWAP.innerHtml,
              trigger: "input changed delay:300ms",
            })}>
            {data.source}
          </Textarea>
          <div data-ref={MARKDOWN_VIEWPORT_SCROLLER_REF} class={viewportScrollerClass} hidden>
            <div data-ref={MARKDOWN_VIEWPORT_HOST_REF} />
          </div>
          <output data-ref={MARKDOWN_VIEWPORT_SAVED_REF} aria-live='off' class='border-t border-border px-4 py-2 text-xs text-muted-foreground'>
            Autosave starts when the editor loads.
          </output>
        </div>
        <Separator orientation='vertical' class='max-lg:hidden' />
        <div class={`${paneClass} max-lg:border-t max-lg:border-border`}>
          <p class={paneHeadClass}>Viewer</p>
          <div id={SHOW_MARKDOWN_VIEWER_ID} class={`${renderedClass} min-h-0 flex-1 overflow-y-auto p-4`}>
            {data.preview}
          </div>
        </div>
      </Resumable>
    </CatalogPanel>
    <CatalogPanel
      id='markdown-tasks'
      title='Task list'
      description='Each box is a form field carrying its line; the server rewrites only the character between the brackets of each box that changed.'>
      <form
        id={SHOW_MARKDOWN_TASKS_ID}
        class='space-y-3'
        {...createHxAttrs({
          post: SHOWCASE_PATHS.api.markdownTasks,
          target: `#${SHOW_MARKDOWN_TASKS_ID}`,
          swap: SWAP.innerHtml,
          trigger: "change",
        })}>
        <MarkdownTasksFields tasks={data.tasks} />
      </form>
    </CatalogPanel>
  </div>
);
