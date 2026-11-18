import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import type { AuthMessage } from "@y-core/forge/auth";

import { createRevealingConsoleNotifier } from "../../../src/auth/services/auth.notify.dev";

const OTP: AuthMessage = { kind: "otp", to: "ada@example.com", code: "482913", expiresAt: 1_800_000_000_000 };
const EMAIL_CHANGE: AuthMessage = {
  kind: "email-change",
  to: "ada.lovelace@example.com",
  url: "https://example.com/auth/email/confirm?token=SECRET-TOKEN",
  expiresAt: 1_800_000_000_000,
};

const SECURITY_EVENT: AuthMessage = {
  kind: "security-event",
  to: "ada@example.com",
  notice: { type: "factor-added", factorKind: "totp-app", at: 1_800_000_000_000 },
};

let captured: string[] = [];
let originalLog: typeof console.log;

beforeEach(() => {
  captured = [];
  originalLog = console.log;
  console.log = (...args: unknown[]) => captured.push(args.map((arg) => JSON.stringify(arg) ?? String(arg)).join(" "));
});

afterEach(() => {
  console.log = originalLog;
});

async function written(message: AuthMessage): Promise<string> {
  await createRevealingConsoleNotifier().send(message, new AbortController().signal);
  return captured.join("\n");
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

  it("prints a security notice's type and its address", async () => {
    const line = await written(SECURITY_EVENT);

    expect(line).toContain('"type":"factor-added"');
    expect(line).toContain("ada@example.com");
  });

  it("reports success", async () => {
    const result = await createRevealingConsoleNotifier().send(OTP, new AbortController().signal);

    expect(result.ok).toBe(true);
  });
});
