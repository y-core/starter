import { describe, expect, it } from "bun:test";

import { elementOf, fakeKV } from "@y-core/forge/testing";

import type { AppEnv } from "../../src/app/types";
import { app } from "./app";
import { createMinimumEnv } from "./bindings";
import { PRODUCTION_CSP, cspNonce, normalisedCsp } from "./headers";

const MINIMUM_ENV = createMinimumEnv();

describe("GET /api/health", () => {
  it("returns healthy", async () => {
    const response = await app.request("/api/health", {}, MINIMUM_ENV);

    const body = (await response.json()) as { ok: boolean; checks: Record<string, boolean> };

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.checks.csrf).toBe(true);
  });

  it("reports csrf unhealthy with a 503 when CSRF_SECRET passes the config schema but cannot become a key ring", async () => {
    const weakRing = { ...MINIMUM_ENV, CSRF_SECRET: "ab".repeat(32) } as AppEnv;

    const response = await app.request("/api/health", {}, weakRing);
    const body = (await response.json()) as { ok: boolean; checks: Record<string, boolean> };

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.checks.csrf).toBe(false);
  });

  it("includes required security headers", async () => {
    const response = await app.request("/api/health", {}, MINIMUM_ENV);

    expect(normalisedCsp(response)).toBe(PRODUCTION_CSP);
    expect(response.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("includes a fresh 128-bit nonce in the CSP header on each response", async () => {
    const first = cspNonce(await app.request("/api/health", {}, MINIMUM_ENV));
    const second = cspNonce(await app.request("/api/health", {}, MINIMUM_ENV));

    expect([first, second].map((nonce) => nonce?.replace(/^[A-Za-z0-9_-]{22}$/, "<nonce>"))).toEqual(["<nonce>", "<nonce>"]);
    expect(first === second).toBe(false);
  });

  it("admits no inline script by hash outside dev", async () => {
    const response = await app.request("/api/health", {}, MINIMUM_ENV);

    expect(normalisedCsp(response)).toBe(PRODUCTION_CSP);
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

const LOGS_ENV = { ...MINIMUM_ENV, LOGS_KV: fakeKV() } as unknown as AppEnv;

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
