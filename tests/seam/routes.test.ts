import { describe, expect, it } from "bun:test";

import { elementOf, fakeKV } from "@y-core/forge/testing";

import type { AppEnv } from "../../src/app/types";
import { app } from "../../src/worker";
import { CONFIG_ENV } from "../env";
import { createTestBindings } from "./bindings";

const SITE_ORIGIN = "https://example.com";

const MOCK_ASSETS = { fetch: async () => new Response("", { status: 200 }) };
const MOCK_ASSETS_404 = { fetch: async () => new Response("Not Found", { status: 404 }) };

const MINIMUM_ENV = { ASSETS: MOCK_ASSETS, SITE_ORIGIN, ...CONFIG_ENV, ...createTestBindings() } as unknown as AppEnv;

describe("GET /api/health", () => {
  it("returns healthy", async () => {
    const response = await app.request("/api/health", {}, MINIMUM_ENV);

    const body = (await response.json()) as { ok: boolean; checks: Record<string, boolean> };

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.checks.csrf).toBe(true);
  });

  it("includes required security headers", async () => {
    const response = await app.request("/api/health", {}, MINIMUM_ENV);

    expect(response.headers.get("content-security-policy")).not.toBeNull();
    expect(response.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("includes a nonce in the CSP header", async () => {
    const response = await app.request("/api/health", {}, MINIMUM_ENV);
    const csp = response.headers.get("content-security-policy") || "";

    expect(csp).toContain("'nonce-");
  });

  it("admits no inline script by hash outside dev", async () => {
    const response = await app.request("/api/health", {}, MINIMUM_ENV);
    const csp = response.headers.get("content-security-policy") || "";

    expect(csp).not.toContain("'sha256-");
  });

  it("returns Cache-Control: no-store", async () => {
    const response = await app.request("/api/health", {}, MINIMUM_ENV);

    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("GET /", () => {
  it("renders the home page", async () => {
    const res = await app.request("/", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    expect(elementOf(await res.text(), "title")).toBe("<title>Forge Studio</title>");
  });
});

const LOGS_ENV = { ...MINIMUM_ENV, LOGS_KV: fakeKV(), ASSETS: MOCK_ASSETS_404 } as unknown as AppEnv;

describe("GET /logs — the production entry", () => {
  // Only a `forge cf dev` build mounts the viewer, so this is the router's own not-found, not a refusal.
  it("serves no log viewer, answering the app's not-found page", async () => {
    const res = await app.request("/logs", {}, LOGS_ENV);
    const text = await res.text();
    expect(res.status).toBe(404);
    expect(elementOf(text, "title")).toBe("<title>Page not found — Forge Studio</title>");
    expect(text).not.toContain("log-tbody");
  });

  it("serves no HTMX partial either", async () => {
    const res = await app.request("/logs", { headers: { "HX-Request": "true" } }, LOGS_ENV);
    expect(res.status).toBe(404);
  });
});
