import { describe, expect, it } from "bun:test";

import { attrOf, elementOf, innerOf, tagOf } from "@y-core/forge/testing";

import { app } from "./app";
import { createMinimumEnv } from "./bindings";

const MINIMUM_ENV = createMinimumEnv();

describe("GET /offline", () => {
  it("renders the offline page as HTML", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(innerOf(elementOf(await res.text(), "h1"))).toBe("You are offline");
  });

  it("links its Return home button to /", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    const link = elementOf(await res.text(), "a", 'data-slot="button"');
    expect(attrOf(link, "href")).toBe("/");
    expect(innerOf(link)).toBe("Return home");
  });

  it("asks crawlers not to index it", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(tagOf(await res.text(), 'name="robots"')).toBe('<meta name="robots" content="noindex">');
  });

  it("forbids HTTP caches from storing it", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("carries no Vary header at all, so never the Vary: * the Cache API refuses to store", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get("vary")).toBeNull();
  });
});

describe("POST /offline", () => {
  it("is refused by the app's CSRF policy before the not-found page, carrying no token", async () => {
    const res = await app.request("/offline", { method: "POST" }, MINIMUM_ENV);
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });
});
