import { createCalloutTransform, createWikiLinkConstruct, defineMarkdownSyntax } from "@y-core/forge/render/markdown";

import { CALLOUT_KINDS } from "./markdown-contract";
import type { WikiPages } from "./types";

/** The showcase dialect — wiki links and callouts over CommonMark and GFM — parsed alike by the server renderer and the editor. @internal */
export const SHOWCASE_SYNTAX = defineMarkdownSyntax({
  inline: [createWikiLinkConstruct({ embedId: () => null })],
  blocks: [createCalloutTransform(CALLOUT_KINDS)],
});

/** The href a wiki link's target resolves to, matched case-insensitively and ignoring surrounding space. @internal */
export function resolveWikiPage(pages: WikiPages, target: string): string | undefined {
  const key = target.trim().toLowerCase();
  return Object.hasOwn(pages, key) ? pages[key] : undefined;
}
