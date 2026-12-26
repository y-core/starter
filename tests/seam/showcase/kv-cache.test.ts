import { describe, expect, it } from "bun:test";

import { readAttributes, findElement, createFakeKV, readInnerMarkup } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { createTestEnv } from "../../env";
import { app, createLoggedApp } from "../app";
import { createMinimumEnv } from "../bindings";

const PAGE_URL = "https://example.com/showcase/platform/kv";

function envWith(bindings: Record<string, unknown>): AppEnv {
  return createTestEnv({ ...createMinimumEnv(), ...bindings });
}

const outcomeOf = (main: string) => /<dt[^>]*>Outcome<\/dt>\s*<dd[^>]*>([^<]*)<\/dd>/.exec(main)?.[1];

describe("GET /showcase/platform/kv", () => {
  it("renders the unbound notice when SHOWCASE_KV is absent, rather than failing the page", async () => {
    const res = await app.request(PAGE_URL, {}, envWith({}));

    expect(res.status).toBe(200);
    const main = findElement(await res.text(), "main");
    expect([readAttributes(main, 'data-slot="alert"'), readInnerMarkup(findElement(main, "div", 'data-slot="alert-title"'))]).toEqual([
      { "data-slot": "alert", "data-tone": "info", "data-appearance": "soft" },
      "SHOWCASE_KV is not bound",
    ]);
    expect(outcomeOf(main)).toBeUndefined();
  });

  it("answers a miss on the first request and a hit on the next, over one namespace", async () => {
    const env = envWith({ SHOWCASE_KV: createFakeKV() });

    const first = await app.request(PAGE_URL, {}, env);
    expect(first.status).toBe(200);
    expect(outcomeOf(findElement(await first.text(), "main"))).toBe("Miss");
    const second = await app.request(PAGE_URL, {}, env);
    expect(outcomeOf(findElement(await second.text(), "main"))).toBe("Hit");
  });

  it("answers 503 uncached with the failed notice, and logs the cause once, when the namespace cannot be read", async () => {
    const { logged, causes } = createLoggedApp();
    const down = { ...createFakeKV(), get: () => Promise.reject(new Error("KV GET failed: 503")) };

    const res = await logged.request(PAGE_URL, {}, envWith({ SHOWCASE_KV: down }));

    expect([res.status, res.headers.get("cache-control")]).toEqual([503, "no-store"]);
    const main = findElement(await res.text(), "main");
    expect([readAttributes(main, 'data-slot="alert"'), readInnerMarkup(findElement(main, "div", 'data-slot="alert-title"'))]).toEqual([
      { "data-slot": "alert", "data-tone": "destructive", "data-appearance": "soft" },
      "The namespace call failed",
    ]);
    expect(outcomeOf(main)).toBeUndefined();
    expect(causes()).toMatchObject([
      { level: "error", message: "Showcase KV cache read failed", data: { error: { detail: "KV GET failed: 503" } } },
    ]);
  });
});
