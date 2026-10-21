import { type SafeHtml, rawHtml } from "@y-core/forge/html";
import {
  codeBlockText,
  createCalloutTransform,
  createWikiLinkConstruct,
  defineMarkdownSyntax,
  type ElementRule,
  type HtmlSchema,
  isSafeUrl,
  type MarkdownNodeHandlers,
  parseMarkdown,
  renderMarkdownHtml,
  sanitizeSvg,
  SVG_ATTRIBUTES,
  SVG_TAGS,
  writeSvg,
} from "@y-core/forge/render/markdown";
import { formMultilineText, v } from "@y-core/forge/validation";

import type { WikiPages } from "./types";

const CALLOUT_KINDS = ["note", "tip", "warning"] as const;

const SYNTAX = defineMarkdownSyntax({
  inline: [createWikiLinkConstruct({ embedId: () => null })],
  blocks: [createCalloutTransform(CALLOUT_KINDS)],
});

const SVG_URL_TAGS = new Set(["use", "pattern"]);

const SVG_ELEMENTS: Readonly<Record<string, ElementRule>> = Object.fromEntries(
  SVG_TAGS.filter((tag) => tag !== "a").map((tag): [string, ElementRule] => [
    tag,
    { attributes: ["id", ...(SVG_ATTRIBUTES[tag] ?? [])], ...(SVG_URL_TAGS.has(tag) ? { urls: ["href", "xlink:href"] } : {}) },
  ]),
);

const SCHEMA: HtmlSchema = {
  url: (candidate) => (isSafeUrl(candidate) ? candidate.value : null),
  elements: {
    p: { attributes: ["class"], patterns: { class: /^callout-title$/ } },
    h1: {},
    h2: { attributes: ["id", "class"], patterns: { class: /^sr-only$/ } },
    h3: {},
    h4: {},
    h5: {},
    h6: {},
    blockquote: {},
    pre: {},
    em: {},
    strong: {},
    del: {},
    hr: {},
    br: {},
    sup: {},
    table: {},
    thead: {},
    tbody: {},
    tr: {},
    ul: { attributes: ["class"], patterns: { class: /^contains-task-list$/ } },
    ol: { attributes: ["start", "class"], patterns: { start: /^\d+$/, class: /^contains-task-list$/ } },
    li: { attributes: ["id", "class"], patterns: { class: /^task-list-item$/ } },
    input: { attributes: ["type", "checked", "disabled"], patterns: { type: /^checkbox$/ }, requires: ["type"] },
    th: { attributes: ["align"], patterns: { align: /^(left|center|right)$/ } },
    td: { attributes: ["align"], patterns: { align: /^(left|center|right)$/ } },
    code: { attributes: ["class"], patterns: { class: /^language-[\w-]+$/ } },
    a: {
      attributes: ["href", "title", "class", "id", "aria-describedby", "aria-label", "data-footnote-ref", "data-footnote-backref"],
      patterns: { class: /^(wiki-link|data-footnote-backref)$/ },
      urls: ["href"],
      requires: ["href"],
    },
    img: { attributes: ["src", "alt", "title"], urls: ["src"], requires: ["src"] },
    section: { attributes: ["data-footnotes", "class"], patterns: { class: /^footnotes$/ } },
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
        const text = codeBlockText(context.document.source, context.unit.start, node.segments);
        const svg = node.lang === "svg" ? sanitizeSvg(text) : null;
        if (svg !== null) {
          writeSvg(svg, writer);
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
        const key = node.target.trim().toLowerCase();
        const href = Object.hasOwn(pages, key) ? pages[key] : undefined;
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

/** Renders a showcase markdown source through the page's allowlist, resolving wiki links against `pages`. @public */
export function renderShowcaseMarkdown(source: string, pages: WikiPages): SafeHtml {
  return rawHtml(renderMarkdownHtml(parseMarkdown(source, SYNTAX), { schema: SCHEMA, handlers: createHandlers(pages) }));
}

/** The longest source the preview action accepts. @public */
export const MARKDOWN_SOURCE_MAX_LENGTH = 10_000;

/** The preview action's form body. @public */
export const MarkdownPreviewSchema = v.strictObject({ source: v.pipe(formMultilineText(), v.maxLength(MARKDOWN_SOURCE_MAX_LENGTH)) });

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
