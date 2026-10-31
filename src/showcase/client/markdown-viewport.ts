import { parseMarkdown, walkMarkdown } from "@y-core/forge/render/markdown";
import { type DialectSpan, mountMarkdownViewport, type ViewportRendering } from "@y-core/forge/render/markdown/editor/client";

import {
  CALLOUT_KINDS,
  MARKDOWN_VIEWPORT_HOST_REF,
  MARKDOWN_VIEWPORT_PAGES_ATTR,
  MARKDOWN_VIEWPORT_STYLED_REF,
  MARKDOWN_VIEWPORT_SCROLLER_REF,
  MARKDOWN_VIEWPORT_SOURCE_REF,
} from "../model/markdown-contract";
import { resolveWikiPage, SHOWCASE_SYNTAX } from "../model/markdown-syntax";
import type { WikiPages } from "../model/types";

const byRef = <T extends Element>(root: Element, ref: string) => root.querySelector<T>(`[data-ref='${ref}']`);

function readPages(pane: Element): WikiPages {
  try {
    const parsed: unknown = JSON.parse(pane.getAttribute(MARKDOWN_VIEWPORT_PAGES_ATTR) ?? "{}");
    return typeof parsed === "object" && parsed !== null ? (parsed as WikiPages) : {};
  } catch {
    return {};
  }
}

/** Each wiki link in one unit's text: a chip naming its page where the server would link it, marked unresolved where it would not. */
function wikiLinkSpans(text: string, pages: WikiPages): DialectSpan[] {
  const spans: DialectSpan[] = [];
  walkMarkdown(parseMarkdown(text, SHOWCASE_SYNTAX), (node, { base }) => {
    if (node.type !== "wikiLink") return undefined;
    const href = resolveWikiPage(pages, node.target);
    spans.push({
      kind: "wikilink",
      from: base + node.start,
      to: base + node.end,
      labelFrom: base + node.start + 2 + (node.label === undefined ? 0 : node.target.length + 1),
      chip: href === undefined ? undefined : { label: node.label ?? node.target, target: href },
    });
    return false;
  });
  return spans;
}

/** Mounts the CodeMirror viewport in place of the pane's textarea, which stays the field htmx posts to the viewer. */
export function mountShowcaseViewport(pane: Element): () => void {
  const source = byRef<HTMLTextAreaElement>(pane, MARKDOWN_VIEWPORT_SOURCE_REF);
  const scroller = byRef<HTMLElement>(pane, MARKDOWN_VIEWPORT_SCROLLER_REF);
  const host = byRef<HTMLElement>(pane, MARKDOWN_VIEWPORT_HOST_REF);
  const styled = byRef<HTMLInputElement>(pane, MARKDOWN_VIEWPORT_STYLED_REF);
  if (!source || !scroller || !host || !styled) return () => {};

  const pages = readPages(pane);
  // Shown before the mount, so the viewport measures a laid-out scroller.
  scroller.hidden = false;
  source.hidden = true;
  const rendering = (): ViewportRendering => (styled.checked ? "rendered" : "raw");
  const viewport = mountMarkdownViewport(host, {
    markdown: source.value,
    mode: "edit",
    rendering: rendering(),
    label: "Markdown source",
    scroller,
    onChange: () => {
      source.value = viewport.getMarkdown();
      source.dispatchEvent(new Event("input", { bubbles: true }));
    },
    dialect: { spans: (text) => wikiLinkSpans(text, pages), calloutKinds: CALLOUT_KINDS },
  });

  const onStyled = () => viewport.setRendering(rendering());
  styled.addEventListener("change", onStyled);
  styled.disabled = false;

  return () => {
    styled.removeEventListener("change", onStyled);
    styled.disabled = true;
    viewport.destroy();
    scroller.hidden = true;
    source.hidden = false;
  };
}
