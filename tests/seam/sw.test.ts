import { describe, expect, it } from "bun:test";

import { createFakeAssetsFetcher } from "@y-core/forge/testing";

import type { AppEnv } from "../../src/app/types";
import { WIDGET_ORIGINS, createTestEnv } from "../env";
import { app } from "./app";
import { createMinimumEnv } from "./bindings";
import { normalizedCsp } from "./headers";

const WORKER_SCRIPT = 'self.addEventListener("install", () => {});';

const workerAssets = () => createFakeAssetsFetcher({ "/sw.js": { body: WORKER_SCRIPT, type: "text/javascript" } });

function envWith(assets: ReturnType<typeof workerAssets>): AppEnv {
  return createTestEnv({ ...createMinimumEnv(), ASSETS: assets });
}

function cspDirectives(header: string | null): Map<string, string[]> {
  const directives = new Map<string, string[]>();
  for (const directive of (header ?? "").split(";")) {
    const [name, ...sources] = directive.trim().split(/\s+/);
    if (name) directives.set(name, sources);
  }
  return directives;
}

describe("GET /sw.js", () => {
  it("is served from ASSETS with its body and content type intact", async () => {
    const assets = workerAssets();
    const res = await app.request("/sw.js", {}, envWith(assets));
    expect(assets.requests).toEqual(["/sw.js"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/javascript");
    expect(await res.text()).toBe(WORKER_SCRIPT);
  });

  it("carries nosniff", async () => {
    const res = await app.request("/sw.js", {}, envWith(workerAssets()));
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("carries a CSP whose connect-src admits the worker's own origin", async () => {
    const res = await app.request("/sw.js", {}, envWith(workerAssets()));
    expect(cspDirectives(normalizedCsp(res)).get("connect-src")).toEqual(["'self'", ...WIDGET_ORIGINS]);
  });
});

describe("GET / CSP for the worker registration", () => {
  it("admits same-origin scripts, the source a worker falls back to", async () => {
    const res = await app.request("/", {}, createMinimumEnv());
    expect(cspDirectives(normalizedCsp(res)).get("script-src")).toEqual(["'self'", "'nonce-N'", ...WIDGET_ORIGINS]);
  });

  it("declares neither worker-src nor child-src, so script-src is what governs the worker", async () => {
    const res = await app.request("/", {}, createMinimumEnv());
    const directives = cspDirectives(normalizedCsp(res));
    expect(directives.has("script-src")).toBe(true);
    expect(directives.has("worker-src")).toBe(false);
    expect(directives.has("child-src")).toBe(false);
  });
});
