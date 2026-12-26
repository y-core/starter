import { parseMarkdown, walkMarkdown } from "@y-core/forge/render/markdown";
// warden-allow apps-code-review-client-import — this file is itself a browser module, which no Worker file imports
import { mountMarkdownViewport } from "@y-core/forge/render/markdown/editor/client";
// warden-allow apps-code-review-client-import — a type-only import, erased from the build
import type { DialectSpan, ViewportRendering } from "@y-core/forge/render/markdown/editor/client";

import { renderShowcaseViewportHtml } from "../model/markdown";
import {
  CALLOUT_KINDS,
  MARKDOWN_VIEWPORT_HOST_REF,
  MARKDOWN_VIEWPORT_HTML_REF,
  MARKDOWN_VIEWPORT_PAGES_ATTR,
  MARKDOWN_VIEWPORT_SAVED_REF,
  MARKDOWN_VIEWPORT_STYLED_REF,
  MARKDOWN_VIEWPORT_SCROLLER_REF,
  MARKDOWN_VIEWPORT_SOURCE_REF,
} from "../model/markdown-contract";
import { resolveWikiPage, showcaseSyntax } from "../model/markdown-syntax";
import type { WikiPages } from "../model/types";
import { createDraftAutosave } from "./markdown-autosave";

const byRef = <T extends Element>(root: Element, ref: string) => root.querySelector<T>(`[data-ref='${ref}']`);

function readPages(pane: Element): WikiPages {
  try {
    const parsed: unknown = JSON.parse(pane.getAttribute(MARKDOWN_VIEWPORT_PAGES_ATTR) ?? "{}");
    return typeof parsed === "object" && parsed !== null ? (parsed as WikiPages) : {};
  } catch {
    return {};
  }
}

function wikiLinkSpans(text: string, pages: WikiPages): DialectSpan[] {
  const spans: DialectSpan[] = [];
  walkMarkdown(parseMarkdown(text, showcaseSyntax), (node, { base }) => {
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

/** The pane's textarea stays the field htmx posts to the viewer. */
export function mountShowcaseViewport(pane: Element): () => void {
  const source = byRef<HTMLTextAreaElement>(pane, MARKDOWN_VIEWPORT_SOURCE_REF);
  const scroller = byRef<HTMLElement>(pane, MARKDOWN_VIEWPORT_SCROLLER_REF);
  const host = byRef<HTMLElement>(pane, MARKDOWN_VIEWPORT_HOST_REF);
  const styled = byRef<HTMLInputElement>(pane, MARKDOWN_VIEWPORT_STYLED_REF);
  const html = byRef<HTMLInputElement>(pane, MARKDOWN_VIEWPORT_HTML_REF);
  const saved = byRef<HTMLOutputElement>(pane, MARKDOWN_VIEWPORT_SAVED_REF);
  if (!source || !scroller || !host || !styled || !html || !saved) return () => {};

  const pages = readPages(pane);
  // Shown before the mount, so the viewport measures a laid-out scroller.
  scroller.hidden = false;
  source.hidden = true;
  const autosave = createDraftAutosave({ read: () => source.value, status: saved, timers: window, now: () => new Date() });
  const rendering = (): ViewportRendering => (html.checked ? "html" : styled.checked ? "styled" : "raw");
  const viewport = mountMarkdownViewport(host, {
    markdown: source.value,
    mode: "edit",
    rendering: rendering(),
    label: "Markdown source",
    scroller,
    onChange: () => {
      source.value = viewport.getMarkdown();
      source.dispatchEvent(new Event("input", { bubbles: true }));
      autosave.touch();
    },
    dialect: {
      spans: (text) => wikiLinkSpans(text, pages),
      calloutKinds: CALLOUT_KINDS,
      html: (markdown) => renderShowcaseViewportHtml(markdown, pages),
    },
  });

  const onRendering = () => viewport.setRendering(rendering());
  for (const toggle of [styled, html]) {
    toggle.addEventListener("change", onRendering);
    toggle.disabled = false;
  }
  const onFocusOut = () => autosave.flush();
  host.addEventListener("focusout", onFocusOut);

  return () => {
    host.removeEventListener("focusout", onFocusOut);
    autosave.flush();
    autosave.dispose();
    for (const toggle of [styled, html]) {
      toggle.removeEventListener("change", onRendering);
      toggle.disabled = true;
    }
    viewport.destroy();
    scroller.hidden = true;
    source.hidden = false;
  };
}
