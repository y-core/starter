import { describe, expect, it } from "bun:test";

import type { AppEnv } from "../../src/app/types";
import { app } from "../../src/worker";
import { CONFIG_ENV } from "../env";
import { createTestBindings } from "./bindings";

const WORKER_SCRIPT = 'self.addEventListener("install", () => {});';

function recordingAssets(): { fetcher: Fetcher; requested: string[] } {
  const requested: string[] = [];
  const fetcher = {
    fetch: async (input: Request) => {
      requested.push(new URL(input.url).pathname);
      return new Response(WORKER_SCRIPT, { status: 200, headers: { "content-type": "text/javascript" } });
    },
  } as unknown as Fetcher;
  return { fetcher, requested };
}

function envWith(assets: Fetcher): AppEnv {
  return { ASSETS: assets, SITE_ORIGIN: "https://example.com", ...CONFIG_ENV, ...createTestBindings() } as unknown as AppEnv;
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
    const assets = recordingAssets();
    const res = await app.request("/sw.js", {}, envWith(assets.fetcher));
    expect(assets.requested).toEqual(["/sw.js"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/javascript");
    expect(await res.text()).toBe(WORKER_SCRIPT);
  });

  it("carries nosniff", async () => {
    const res = await app.request("/sw.js", {}, envWith(recordingAssets().fetcher));
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("carries a CSP whose connect-src admits the worker's own origin", async () => {
    const res = await app.request("/sw.js", {}, envWith(recordingAssets().fetcher));
    expect(cspDirectives(res.headers.get("content-security-policy")).get("connect-src")).toContain("'self'");
  });
});

describe("GET / CSP for the worker registration", () => {
  it("admits same-origin scripts, the source a worker falls back to", async () => {
    const res = await app.request("/", {}, envWith(recordingAssets().fetcher));
    expect(cspDirectives(res.headers.get("content-security-policy")).get("script-src")).toContain("'self'");
  });

  it("declares neither worker-src nor child-src, so script-src is what governs the worker", async () => {
    const res = await app.request("/", {}, envWith(recordingAssets().fetcher));
    const directives = cspDirectives(res.headers.get("content-security-policy"));
    expect(directives.has("script-src")).toBe(true);
    expect(directives.has("worker-src")).toBe(false);
    expect(directives.has("child-src")).toBe(false);
  });
});
