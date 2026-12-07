import { markSafeHtml } from "@y-core/forge/html";
import type { SafeHtml } from "@y-core/forge/html";
import {
  readCodeBlockText,
  createUrlPolicy,
  listTasks,
  MARKDOWN_ELEMENTS,
  parseMarkdown,
  renderMarkdownHtml,
  sanitizeSvg,
  setTasks,
  SVG_ATTRIBUTES,
  SVG_TAGS,
  writeSvg,
} from "@y-core/forge/render/markdown";
import type { ElementRule, HtmlSchema, MarkdownNodeHandlers } from "@y-core/forge/render/markdown";
import type { Result } from "@y-core/forge/result";
import { createFormMultilineText, v } from "@y-core/forge/validation";

import { resolveWikiPage, SHOWCASE_SYNTAX } from "./markdown-syntax";
import type { ShowcaseTaskList, WikiPages } from "./types";

const SVG_URL_TAGS = new Set(["use", "pattern"]);

const SVG_ELEMENTS: Readonly<Record<string, ElementRule>> = Object.fromEntries(
  SVG_TAGS.filter((tag) => tag !== "a").map((tag): [string, ElementRule] => [
    tag,
    { attributes: ["id", ...(SVG_ATTRIBUTES[tag] ?? [])], ...(SVG_URL_TAGS.has(tag) ? { urls: ["href", "xlink:href"] } : {}) },
  ]),
);

const allowsUrl = createUrlPolicy({ linkProtocols: ["https", "mailto"], srcProtocols: ["https"] });

const SCHEMA: HtmlSchema = {
  url: (candidate) => (allowsUrl(candidate) ? candidate.value : null),
  elements: {
    ...MARKDOWN_ELEMENTS,
    p: { attributes: [...(MARKDOWN_ELEMENTS.p?.attributes ?? []), "class"], patterns: { class: /^callout-title$/ } },
    code: { ...MARKDOWN_ELEMENTS.code, patterns: { class: /^language-[\w-]+$/ } },
    a: { ...MARKDOWN_ELEMENTS.a, patterns: { class: /^(wiki-link|data-footnote-backref)$/ } },
    img: { ...MARKDOWN_ELEMENTS.img, requires: ["src"] },
    aside: { attributes: ["class"], patterns: { class: /^callout callout-(note|tip|warning)$/ } },
    ...SVG_ELEMENTS,
    svgA: { tag: "a", attributes: ["id", ...(SVG_ATTRIBUTES.a ?? [])], urls: ["href", "xlink:href"] },
  },
};

function createHandlers(pages: WikiPages): MarkdownNodeHandlers {
  return {
    code: {
      enter: (node, context) => {
        if (node.type !== "code") return;
        const { writer } = context;
        const text = readCodeBlockText(context.document.source, context.unit.start, node.segments);
        const svg = node.lang === "svg" ? sanitizeSvg(text) : null;
        if (svg?.ok) {
          writeSvg(svg.data, writer);
          return;
        }
        writer.open("pre");
        writer.open("code", node.lang === null ? [] : [["class", `language-${node.lang}`]]);
        writer.text(text === "" ? "" : text + "\n");
        writer.close();
        writer.close();
      },
    },
    callout: {
      enter: (node, context) => {
        if (node.type !== "callout") return;
        const { writer } = context;
        writer.open("aside", [["class", `callout callout-${node.kind}`]]);
        if (node.title.length === 0) return;
        writer.open("p", [["class", "callout-title"]]);
        for (const child of node.title) context.render(child);
        writer.close();
      },
      children: (node) => (node.type === "callout" ? node.children : null),
      leave: (_node, { writer }) => writer.close(),
      layout: "loose",
    },
    wikiLink: {
      enter: (node, { writer }) => {
        if (node.type !== "wikiLink") return;
        const href = resolveWikiPage(pages, node.target);
        writer.open(
          "a",
          href === undefined
            ? [["class", "wiki-link"]]
            : [
                ["href", href],
                ["class", "wiki-link"],
              ],
        );
        writer.text(node.label ?? node.target);
        writer.close();
      },
    },
  };
}

const RENDER_OPTIONS = { schema: SCHEMA, links: { rel: "nofollow noopener" }, headingOffset: 1, breaks: true } as const;

/** Renders a showcase markdown source through the page's allowlist, resolving wiki links against `pages`. @public */
export function renderShowcaseMarkdown(source: string, pages: WikiPages): SafeHtml {
  return markSafeHtml(renderMarkdownHtml(parseMarkdown(source, SHOWCASE_SYNTAX), { ...RENDER_OPTIONS, handlers: createHandlers(pages) }));
}

/** Renders a showcase markdown source as the CodeMirror viewport's `html` rendering, each top-level block anchored to its source line. @public */
export function renderShowcaseViewportHtml(source: string, pages: WikiPages): string {
  return renderMarkdownHtml(parseMarkdown(source, SHOWCASE_SYNTAX), { ...RENDER_OPTIONS, handlers: createHandlers(pages), lineAnchors: true });
}

/** Renders a showcase markdown source with each task box a `task` field, counting the boxes and the ticked ones. @public */
export function renderShowcaseTasks(source: string, pages: WikiPages): ShowcaseTaskList {
  const document = parseMarkdown(source, SHOWCASE_SYNTAX);
  const tasks = listTasks(document);
  return {
    source,
    rendering: markSafeHtml(renderMarkdownHtml(document, { ...RENDER_OPTIONS, handlers: createHandlers(pages), tasks: { name: TASK_FIELD } })),
    done: tasks.filter((task) => task.checked).length,
    total: tasks.length,
  };
}

/** Ticks the task boxes on `ticked` lines and unticks every other, or fails with the lines that hold no box. @public */
export function tickShowcaseTasks(source: string, ticked: readonly number[]): Result<string, readonly number[]> {
  return setTasks(source, parseMarkdown(source, SHOWCASE_SYNTAX), new Set(ticked));
}

/** The longest source the preview action accepts. @public */
export const MARKDOWN_SOURCE_MAX_LENGTH = 10_000;

/** The preview action's form body. @public */
export const MarkdownPreviewSchema = v.strictObject({ source: v.pipe(createFormMultilineText(), v.maxLength(MARKDOWN_SOURCE_MAX_LENGTH)) });

/** The form field each task box posts its line under. @public */
export const TASK_FIELD = "task";

const TaskLineSchema = v.pipe(v.string(), v.regex(/^\d+$/), v.transform(Number), v.minValue(1));

/** The task form's body: the source, and the line of each ticked box, which a form posts once or repeated. @public */
export const MarkdownTasksSchema = v.strictObject({
  source: MarkdownPreviewSchema.entries.source,
  [TASK_FIELD]: v.optional(
    v.pipe(
      v.union([TaskLineSchema, v.array(TaskLineSchema)]),
      v.transform((lines) => (Array.isArray(lines) ? lines : [lines])),
    ),
    [],
  ),
});

/** The document the editor opens on, exercising each construct the dialect adds. @public */
export const MARKDOWN_SAMPLE = `# Markdown, rendered on the server

Every element passes through an allowlist writer, so **nothing outside it can reach the page**.

> [!NOTE] Callouts
> A blockquote that opens with a kind becomes an aside.

> [!WARNING] Raw HTML stays text
> <script>alert(1)</script> is shown, never run.

Wiki links resolve against the showcase: [[Theme customiser]], [[Components|the component catalog]] and [[Nowhere]].

\`\`\`svg
<svg viewBox="0 0 120 40" role="img" aria-label="Two shapes"><script>alert(1)</script><rect width="120" height="40" rx="8" fill="currentColor" opacity="0.15" onclick="alert(1)"/><circle cx="20" cy="20" r="10" fill="currentColor"/></svg>
\`\`\`

- [x] Parse the source
- [ ] Render the footnote[^1]

[^1]:Rendered after the document.
`;

/** The task list the task form opens on. @public */
export const MARKDOWN_TASK_SAMPLE = `Release checklist

- [x] Tag the release
- [ ] Publish the notes
  - [ ] Link the [[Markdown]] page
- [ ] Announce it
`;
