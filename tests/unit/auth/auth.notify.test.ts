import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import type { AuthMessage } from "@y-core/forge/auth";

import { createConsoleNotifier } from "../../../src/auth/services/auth.notify";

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
  await createConsoleNotifier().send(message, new AbortController().signal);
  return captured.join("\n");
}

describe("createConsoleNotifier — the notifier every entry gets unless the dev wiring replaces it", () => {
  it("writes neither the address nor the code for a sign-in code", async () => {
    const line = await written(OTP);

    expect(line).not.toContain("ada@example.com");
    expect(line).not.toContain("482913");
  });

  it("writes no address or token URL for an email change", async () => {
    const line = await written(EMAIL_CHANGE);

    expect(line).not.toContain("ada.lovelace@example.com");
    expect(line).not.toContain("SECRET-TOKEN");
    expect(line).not.toContain("https://example.com/auth/email/confirm");
  });

  it("still records that a message was sent, and of which kind", async () => {
    const line = await written(OTP);

    expect(line).toContain("auth.notify");
    expect(line).toContain("otp");
  });

  it("writes no address for a security notice, only its kind", async () => {
    const line = await written(SECURITY_EVENT);

    expect(line).not.toContain("ada@example.com");
    expect(line).toContain("security-event");
  });

  it("reports success, so a suppressed credential is not read as a delivery failure", async () => {
    const result = await createConsoleNotifier().send(OTP, new AbortController().signal);

    expect(result.ok).toBe(true);
  });
});
