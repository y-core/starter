import { describe, expect, it } from "bun:test";

import { elementOf, innerOf, tagOf } from "@y-core/forge/testing";

import type { AppEnv } from "../../src/app/types";
import { app } from "../../src/worker";
import { CONFIG_ENV } from "../env";
import { createTestBindings } from "./bindings";

const MOCK_ASSETS = { fetch: async () => new Response("Not Found", { status: 404 }) };

const MINIMUM_ENV = { ASSETS: MOCK_ASSETS, SITE_ORIGIN: "https://example.com", ...CONFIG_ENV, ...createTestBindings() } as unknown as AppEnv;

describe("GET /offline", () => {
  it("renders the offline page as HTML", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(innerOf(elementOf(await res.text(), "h1"))).toBe("You are offline");
  });

  it("asks crawlers not to index it", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(tagOf(await res.text(), 'name="robots"')).toBe('<meta name="robots" content="noindex">');
  });

  it("forbids HTTP caches from storing it", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("carries no Vary: *, which the Cache API refuses to store", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    const vary = (res.headers.get("vary") ?? "").split(",").map((field) => field.trim());
    expect(vary).not.toContain("*");
  });
});

describe("POST /offline", () => {
  it("is answered by the not-found page", async () => {
    const res = await app.request("/offline", { method: "POST" }, MINIMUM_ENV);
    expect(res.status).toBe(404);
    expect(innerOf(elementOf(await res.text(), "h1"))).toBe("Page not found");
  });
});
