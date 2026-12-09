import { describe, expect, it } from "bun:test";

import type { AuthMessage } from "@y-core/forge/auth";
import { captureLogs, createQuietChannel } from "@y-core/forge/testing";

import { createRevealingConsoleNotifier } from "../../../src/auth/services/auth.notify.dev";

const OTP: AuthMessage = { kind: "otp", to: "ada@example.com", code: "482913", expiresAt: 1_800_000_000_000 };
const EMAIL_CHANGE: AuthMessage = {
  kind: "email-change",
  to: "ada.lovelace@example.com",
  url: "https://example.com/auth/email/confirm?token=SECRET-TOKEN",
  expiresAt: 1_800_000_000_000,
};
const OTP_UNLOCK: AuthMessage = {
  kind: "otp-unlock",
  to: "ada@example.com",
  url: "https://example.com/auth/unlock?token=UNLOCK-TOKEN",
  expiresAt: 1_800_000_000_000,
};

const SECURITY_EVENT: AuthMessage = {
  kind: "security-event",
  to: "ada@example.com",
  notice: { type: "factor-added", factorKind: "totp-app", at: 1_800_000_000_000 },
};

async function written(message: AuthMessage): Promise<string> {
  const capture = captureLogs();
  await createRevealingConsoleNotifier([capture.channel]).send(message, new AbortController().signal);
  return JSON.stringify(capture.records);
}

describe("createRevealingConsoleNotifier — the development entry's notifier", () => {
  it("prints the sign-in code and its address, which is the whole point of the PoC notifier", async () => {
    const line = await written(OTP);

    expect(line).toContain("482913");
    expect(line).toContain("ada@example.com");
  });

  it("prints the email-change confirmation URL", async () => {
    const line = await written(EMAIL_CHANGE);

    expect(line).toContain("SECRET-TOKEN");
  });

  it("prints the emailed-code unlock URL and its address", async () => {
    const line = await written(OTP_UNLOCK);

    expect(line).toContain("UNLOCK-TOKEN");
    expect(line).toContain("ada@example.com");
  });

  it("prints a security notice's type and its address", async () => {
    const line = await written(SECURITY_EVENT);

    expect(line).toContain('"type":"factor-added"');
    expect(line).toContain("ada@example.com");
  });

  it("reports success", async () => {
    const result = await createRevealingConsoleNotifier([createQuietChannel()]).send(OTP, new AbortController().signal);

    expect(result.ok).toBe(true);
  });
});
