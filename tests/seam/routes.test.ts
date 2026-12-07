import { describe, expect, it } from "bun:test";

import { findElement, createFakeKV } from "@y-core/forge/testing";

import type { AppEnv } from "../../src/app/types";
import { HEALTH_SECRET } from "../env";
import { app } from "./app";
import { createMinimumEnv } from "./bindings";
import { PRODUCTION_CSP, cspNonce, normalisedCsp } from "./headers";

const MINIMUM_ENV = createMinimumEnv();

describe("GET /api/health", () => {
  it("answers liveness alone, naming no check", async () => {
    const response = await app.request("/api/health", {}, MINIMUM_ENV);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  // The slot check is the ring import's own strength rule, so a key too uniform to import never reaches the csrf check.
  it("refuses to serve with a 500 when an APP_KEY slot is too uniform to be a key", async () => {
    const weakRing = { ...MINIMUM_ENV, APP_KEY_A: "ab".repeat(32) } as AppEnv;

    const response = await app.request("/api/health", {}, weakRing);

    expect(response.status).toBe(500);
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

describe("GET /api/health/deep", () => {
  const deep = (headers: Record<string, string>) => app.request("/api/health/deep", { headers }, createMinimumEnv());

  it("runs the checks for a monitor carrying the health secret", async () => {
    const response = await deep({ "x-health-secret": HEALTH_SECRET });

    const body = (await response.json()) as { ok: boolean; checks: Record<string, boolean> };

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.checks.csrf).toBe(true);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("refuses a request with no health secret with 403, before any check runs", async () => {
    const response = await deep({});

    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Forbidden");
  });

  it("refuses a request carrying the wrong health secret with 403", async () => {
    const response = await deep({ "x-health-secret": "f".repeat(64) });

    expect(response.status).toBe(403);
  });
});

describe("GET /", () => {
  it("renders the home page", async () => {
    const res = await app.request("/", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    expect(findElement(await res.text(), "title")).toBe("<title>Forge Studio</title>");
  });
});

const LOGS_ENV = { ...MINIMUM_ENV, LOGS_KV: createFakeKV() } as unknown as AppEnv;

describe("GET /logs — the production entry", () => {
  // Only a `forge cf dev` build mounts the viewer, so this is the router's own not-found, not a refusal.
  it("serves no log viewer, answering the app's not-found page", async () => {
    const res = await app.request("/logs", {}, LOGS_ENV);
    const text = await res.text();
    expect(res.status).toBe(404);
    expect(findElement(text, "title")).toBe("<title>Page not found — Forge Studio</title>");
    expect(text).not.toContain("log-tbody");
  });

  it("serves no HTMX partial either", async () => {
    const res = await app.request("/logs", { headers: { "HX-Request": "true" } }, LOGS_ENV);
    expect(res.status).toBe(404);
  });
});
