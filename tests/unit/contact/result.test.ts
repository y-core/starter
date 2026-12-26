import { describe, expect, it } from "bun:test";

import {
  ANNOUNCE_BUSY_CHANNEL,
  ANNOUNCE_COPY_CHANNEL,
  ANNOUNCE_DOWNLOAD_CHANNEL,
  ANNOUNCE_FAILURE_CHANNEL,
  ANNOUNCE_FORM_ERROR_CHANNEL,
  ANNOUNCE_TOAST_CHANNEL,
  ANNOUNCE_TURNSTILE_CHANNEL,
} from "@y-core/forge/ui/contracts";

const FORGE_CHANNELS = [
  ANNOUNCE_BUSY_CHANNEL,
  ANNOUNCE_COPY_CHANNEL,
  ANNOUNCE_DOWNLOAD_CHANNEL,
  ANNOUNCE_FAILURE_CHANNEL,
  ANNOUNCE_FORM_ERROR_CHANNEL,
  ANNOUNCE_TOAST_CHANNEL,
  ANNOUNCE_TURNSTILE_CHANNEL,
];

async function loadResultScope() {
  const hadDocument = "document" in globalThis;
  Object.assign(globalThis, { document: { addEventListener: () => undefined } });
  try {
    return await import("../../../src/contact/client/result");
  } finally {
    if (!hadDocument) Reflect.deleteProperty(globalThis, "document");
  }
}

describe("the contact result channel", () => {
  it("is none of forge's announce channels, so announcing the contact outcome never cancels one of forge's announcements", async () => {
    const { CONTACT_RESULT_CHANNEL } = await loadResultScope();
    // warden-allow apps-code-review-substring-markup — membership in an array of channel names
    expect(FORGE_CHANNELS).not.toContain(CONTACT_RESULT_CHANNEL);
  });
});
