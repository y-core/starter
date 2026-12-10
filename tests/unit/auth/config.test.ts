import { describe, expect, it } from "bun:test";

import { configStore } from "../../../src/app/config";
import { CONFIG_ENV } from "../../env";

const COMPLETE_ENV: Record<string, string> = { SITE_ORIGIN: "https://example.com", ...CONFIG_ENV };

const CLIENT_ID = "01920000-0000-7000-8000-0000000000c1";
// 32 bytes as unpadded base64url: 43 characters from the URL-safe alphabet.
const CLIENT_SECRET = `${"Ab0_-".repeat(8)}xyz`;

function config(overrides: Record<string, string>) {
  return configStore.get({ ...COMPLETE_ENV, ...overrides });
}

describe("configStore — AUTH_CLIENT_ID", () => {
  it("accepts the UUID the auth host registered this app under, and carries it", () => {
    expect(config({ AUTH_CLIENT_ID: CLIENT_ID }).auth.clientId).toBe(CLIENT_ID);
  });

  it("refuses the client's slug in place of its UUID", () => {
    expect(() => config({ AUTH_CLIENT_ID: "starter" })).toThrow();
  });

  it("refuses a UUID one hex digit short", () => {
    expect(() => config({ AUTH_CLIENT_ID: CLIENT_ID.slice(0, -1) })).toThrow();
  });

  it("refuses a deployment that configures no client id", () => {
    const { AUTH_CLIENT_ID: _absent, ...env } = COMPLETE_ENV;
    expect(() => configStore.get(env)).toThrow();
  });
});

describe("configStore — AUTH_CLIENT_SECRET", () => {
  it("accepts 43 base64url characters, and carries them", () => {
    expect(config({ AUTH_CLIENT_SECRET: CLIENT_SECRET }).auth.clientSecret).toBe(CLIENT_SECRET);
  });

  it("refuses a secret one character short", () => {
    expect(() => config({ AUTH_CLIENT_SECRET: CLIENT_SECRET.slice(1) })).toThrow();
  });

  it("refuses a secret one character too long", () => {
    expect(() => config({ AUTH_CLIENT_SECRET: `${CLIENT_SECRET}A` })).toThrow();
  });

  it("refuses standard base64's + and / in place of the URL-safe alphabet", () => {
    expect(() => config({ AUTH_CLIENT_SECRET: `${CLIENT_SECRET.slice(2)}+/` })).toThrow();
  });

  it("refuses padded base64", () => {
    expect(() => config({ AUTH_CLIENT_SECRET: `${CLIENT_SECRET.slice(1)}=` })).toThrow();
  });

  it("refuses a deployment that configures no client secret", () => {
    const { AUTH_CLIENT_SECRET: _absent, ...env } = COMPLETE_ENV;
    expect(() => configStore.get(env)).toThrow();
  });
});

describe("configStore — AUTH_ISSUER", () => {
  it("accepts the auth host's origin, and carries it", () => {
    expect(config({ AUTH_ISSUER: "https://login.example.org" }).auth.issuer).toBe("https://login.example.org");
  });

  it("refuses an issuer that is not a URL", () => {
    expect(() => config({ AUTH_ISSUER: "auth.example.test" })).toThrow();
  });
});
