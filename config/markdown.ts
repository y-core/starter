/** The markdown conventions this app's prose is held to. */

import type { MarkdownCheckConfig } from "@y-core/forge/tooling/gate";

export const MARKDOWN = {
  sources: ["README.md", "CLAUDE.md", "AGENTS.md"],
  rules: {
    // 148 is `.oxfmtrc.json`'s `printWidth`, so prose and TypeScript wrap at the same column.
    lineLength: { limit: 148, level: "fail", exempt: ["link", "table", "heading", "fence"] },
  },
} satisfies Omit<MarkdownCheckConfig, "root">;
