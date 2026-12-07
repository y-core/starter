import { describe, expect, it } from "bun:test";

import { configStore } from "../../../src/app/config";
import { CONFIG_ENV } from "../../env";

const COMPLETE_ENV: Record<string, string> = { SITE_ORIGIN: "https://example.com", ...CONFIG_ENV };

// 32 bytes of hex is the floor forge's key ring imports: 64 characters.
const NEWER_KEY = "0123456789abcdef".repeat(4);
const OLDER_KEY = "fedcba9876543210".repeat(4);

describe("configStore — AUTH_KEY is two hex slots and a selector", () => {
  it("refuses a slot one hex character short of 64", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, AUTH_KEY_A: NEWER_KEY.slice(1) })).toThrow();
  });

  it("refuses a 65-character slot, since hex encodes a byte in two characters", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, AUTH_KEY_B: `${NEWER_KEY}0` })).toThrow();
  });

  it("refuses a 64-character slot that is not hex", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, AUTH_KEY_A: "g".repeat(64) })).toThrow();
  });

  it("refuses a comma-joined ring in one slot", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, AUTH_KEY_A: `${NEWER_KEY},${OLDER_KEY}` })).toThrow();
  });

  it("refuses two slots holding the same key, whatever its case", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, AUTH_KEY_A: NEWER_KEY, AUTH_KEY_B: NEWER_KEY.toUpperCase() })).toThrow();
  });

  it("refuses a selector other than A or B", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, AUTH_KEY_ACTIVE: "C" })).toThrow();
  });

  it("accepts a key in uppercase hex", () => {
    const upper = NEWER_KEY.toUpperCase();
    expect(configStore.get({ ...COMPLETE_ENV, AUTH_KEY_A: upper, AUTH_KEY_B: OLDER_KEY }).auth.keyRing).toEqual([upper, OLDER_KEY]);
  });

  it("resolves the slot the selector names first", () => {
    const config = configStore.get({ ...COMPLETE_ENV, AUTH_KEY_A: OLDER_KEY, AUTH_KEY_B: NEWER_KEY, AUTH_KEY_ACTIVE: "B" });
    expect(config.auth.keyRing).toEqual([NEWER_KEY, OLDER_KEY]);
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
