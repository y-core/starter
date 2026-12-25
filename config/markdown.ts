import type { MarkdownCheckOptions } from "@y-core/forge/tooling/gate";

export const MARKDOWN = {
  sources: ["README.md", "CLAUDE.md", "AGENTS.md", "src", "config", "tests"],
  rules: {
    // `.oxfmtrc.json`'s `printWidth`, so prose and TypeScript wrap at the same column.
    lineLength: { limit: 148, level: "fail", exempt: ["link", "table", "heading", "fence"] },
  },
} satisfies Omit<MarkdownCheckOptions, "root">;
