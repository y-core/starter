import { describe, expect, it } from "bun:test";

import { readAttribute, findElement, findElements, readInnerMarkup, findTag } from "@y-core/forge/testing";

import { app } from "./app";
import { createMinimumEnv } from "./bindings";

const MINIMUM_ENV = createMinimumEnv();

describe("GET /offline", () => {
  it("renders the offline page as HTML", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(readInnerMarkup(findElement(await res.text(), "h1"))).toBe("You are offline");
  });

  it("links its Return home button to /", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    const link = findElements(await res.text(), "a", 'data-slot="button"').find((a) => readInnerMarkup(a) === "Return home") ?? "";
    expect(readAttribute(link, "href")).toBe("/");
  });

  it("asks crawlers not to index it", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(findTag(await res.text(), 'name="robots"')).toBe('<meta name="robots" content="noindex">');
  });

  it("forbids HTTP caches from storing it", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("varies only on the htmx headers its page reads, so never the Vary: * the Cache API refuses to store", async () => {
    const res = await app.request("/offline", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get("vary")).toBe("hx-request, hx-request-type");
  });
});

describe("POST /offline", () => {
  it("is refused by the app's CSRF policy before the not-found page, carrying no token", async () => {
    const res = await app.request("/offline", { method: "POST" }, MINIMUM_ENV);
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });
});
