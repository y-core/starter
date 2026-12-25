import { createCalloutTransform, createWikiLinkConstruct, defineMarkdownSyntax } from "@y-core/forge/render/markdown";

import { CALLOUT_KINDS } from "./markdown-contract";
import type { WikiPages } from "./types";

export const showcaseSyntax = defineMarkdownSyntax({
  inline: [createWikiLinkConstruct({ embedId: () => null })],
  blocks: [createCalloutTransform(CALLOUT_KINDS)],
});

export function resolveWikiPage(pages: WikiPages, target: string): string | undefined {
  const key = target.trim().toLowerCase();
  return Object.hasOwn(pages, key) ? pages[key] : undefined;
}
