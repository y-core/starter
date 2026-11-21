import { describe, expect, it } from "bun:test";

import { configStore } from "../../../src/app/config";
import { CONFIG_ENV } from "../../env";

const COMPLETE_ENV: Record<string, string> = { SITE_ORIGIN: "https://example.com", ...CONFIG_ENV };

// 32 bytes of hex is the floor forge's key ring imports: 64 characters.
const NEWER_KEY = "0123456789abcdef".repeat(4);
const OLDER_KEY = "fedcba9876543210".repeat(4);

describe("configStore — SESSION_SECRET is a hex key ring", () => {
  it("refuses a key one hex character short of 64", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, SESSION_SECRET: NEWER_KEY.slice(1) })).toThrow();
  });

  it("refuses a 65-character key, since hex encodes a byte in two characters", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, SESSION_SECRET: `${NEWER_KEY}0` })).toThrow();
  });

  it("refuses a 65-character key in AUTH_KEY_RING too", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, AUTH_KEY_RING: `${NEWER_KEY}0` })).toThrow();
  });

  it("refuses a 64-character key that is not hex", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, SESSION_SECRET: "g".repeat(64) })).toThrow();
  });

  it("refuses an empty entry between two commas", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, SESSION_SECRET: `${NEWER_KEY},,${OLDER_KEY}` })).toThrow();
  });

  it("accepts a key in uppercase hex", () => {
    const upper = NEWER_KEY.toUpperCase();
    expect(configStore.get({ ...COMPLETE_ENV, SESSION_SECRET: upper }).auth.sessionSecret).toEqual([upper]);
  });

  it("refuses a key one hex character short of 64 in AUTH_KEY_RING too", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, AUTH_KEY_RING: NEWER_KEY.slice(1) })).toThrow();
  });

  it("accepts two comma-joined keys and keeps them newest first", () => {
    const config = configStore.get({ ...COMPLETE_ENV, SESSION_SECRET: `${NEWER_KEY}, ${OLDER_KEY}` });
    expect(config.auth.sessionSecret).toEqual([NEWER_KEY, OLDER_KEY]);
  });
});

describe("configStore — ADMIN_APPROVAL_CODE", () => {
  it("refuses a deployment that configures no approval code", () => {
    const { ADMIN_APPROVAL_CODE: _dropped, ...env } = COMPLETE_ENV;
    expect(() => configStore.get(env)).toThrow();
  });

  it("refuses a code one character short of 32", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, ADMIN_APPROVAL_CODE: "a".repeat(31) })).toThrow();
  });

  it("accepts a 32-character code and carries it as the approval code", () => {
    const code = "a".repeat(32);
    expect(configStore.get({ ...COMPLETE_ENV, ADMIN_APPROVAL_CODE: code }).auth.approvalCode).toBe(code);
  });
});
