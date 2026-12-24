import { describe, expect, it } from "bun:test";

import { runWebBotAuthDemo } from "../../../src/showcase/services/web-bot-auth";

const NOW = 1_795_348_800_000;
const TARGET_URL = "https://example.com/showcase/platform/signing/webhook";

describe("runWebBotAuthDemo", () => {
  it("judges each label's window before its key: unknown-key inside 300 s, expired at 60 s, then not-yet-valid and expires-before-created", async () => {
    expect(await runWebBotAuthDemo({ targetUrl: TARGET_URL, now: () => NOW })).toEqual({
      agent: "https://agent.example",
      wideTolerance: 300,
      narrowTolerance: 60,
      lateWide: "unknown-key",
      lateNarrow: "expired",
      early: "not-yet-valid",
      inverted: "expires-before-created",
    });
  });
});
