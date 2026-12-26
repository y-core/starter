import { describe, expect, it } from "bun:test";

import { listAssetSecurityHeaders } from "@y-core/forge/security";

import { configStore, securityHeaders } from "../../src/app/config";
import { CONFIG_ENV } from "../env";

const PRODUCTION_ORIGIN = "https://forge-starter.workers.dev";

const COMPLETE_ENV: Record<string, string> = { SITE_ORIGIN: "https://example.com", ...CONFIG_ENV };

function envWithout(key: string): Record<string, unknown> {
  const { [key]: _dropped, ...rest } = COMPLETE_ENV;
  return rest;
}

describe("configStore — SITE_ORIGIN falls through to the literal", () => {
  it("resolves to the production origin when the environment carries none", () => {
    const config = configStore.get(envWithout("SITE_ORIGIN"));
    expect(config.site.url.origin).toBe(PRODUCTION_ORIGIN);
  });

  it("derives allowedOrigins from the literal, naming this app's own host and no other", () => {
    const config = configStore.get(envWithout("SITE_ORIGIN"));
    expect(config.site.url.allowedOrigins).toEqual([PRODUCTION_ORIGIN]);
  });

  it("never falls back to a placeholder host", () => {
    const config = configStore.get(envWithout("SITE_ORIGIN"));
    // warden-allow apps-code-review-substring-markup — a hostname, not markup
    expect(config.site.url.hostname).not.toContain("yourdomain.com");
    // warden-allow apps-code-review-substring-markup — a hostname, not markup
    expect(config.site.url.hostname).not.toContain("example.com");
  });

  it("still refuses a secret the environment does not carry", () => {
    expect(() => configStore.get(envWithout("APP_KEY_A"))).toThrow();
  });
});

describe("configStore — SITE_ORIGIN from the environment", () => {
  it("outranks the literal when present", () => {
    const config = configStore.get({ ...COMPLETE_ENV });
    expect(config.site.url.origin).toBe("https://example.com");
  });

  it("derives allowedOrigins from the environment value", () => {
    const config = configStore.get({ ...COMPLETE_ENV });
    expect(config.site.url.allowedOrigins).toEqual(["https://example.com"]);
  });

  it("rejects a plain http non-loopback origin", () => {
    expect(() => configStore.get({ ...COMPLETE_ENV, SITE_ORIGIN: "http://example.com" })).toThrow();
  });

  it("accepts the canonical devbox origin", () => {
    const config = configStore.get({ ...COMPLETE_ENV, SITE_ORIGIN: "https://starter.devbox.test:8443" });
    expect(config.site.url.origin).toBe("https://starter.devbox.test:8443");
  });

  it("accepts the proxy-less loopback origin", () => {
    // warden-allow apps-testing-origin-spelling — the value the config parser is given; no browser run sends it
    const config = configStore.get({ ...COMPLETE_ENV, SITE_ORIGIN: "https://localhost:8787" });
    // warden-allow apps-testing-origin-spelling — the value the config parser is given; no browser run sends it
    expect(config.site.url.origin).toBe("https://localhost:8787");
  });
});

describe('configStore — site.indexable admits only the exact string "true"', () => {
  it("is false when SITE_INDEXABLE is absent", () => {
    expect(configStore.get({ ...COMPLETE_ENV }).site.indexable).toBe(false);
  });

  it('is true for "true"', () => {
    expect(configStore.get({ ...COMPLETE_ENV, SITE_INDEXABLE: "true" }).site.indexable).toBe(true);
  });

  it('is false for "1"', () => {
    expect(configStore.get({ ...COMPLETE_ENV, SITE_INDEXABLE: "1" }).site.indexable).toBe(false);
  });

  it('is false for "TRUE"', () => {
    expect(configStore.get({ ...COMPLETE_ENV, SITE_INDEXABLE: "TRUE" }).site.indexable).toBe(false);
  });

  it('is false for "yes"', () => {
    expect(configStore.get({ ...COMPLETE_ENV, SITE_INDEXABLE: "yes" }).site.indexable).toBe(false);
  });
});

describe("securityHeaders — the request-independent set every _headers rule carries", () => {
  const headers = new Map(listAssetSecurityHeaders(securityHeaders));

  it("pins HSTS for two years across subdomains, preload-eligible", () => {
    expect(headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
  });

  it("forbids MIME sniffing", () => {
    expect(headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("keeps every asset same-origin for cross-origin embedding", () => {
    expect(headers.get("cross-origin-resource-policy")).toBe("same-origin");
  });
});
