import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { attachPrecache, type PrecachePlan } from "../../src/client/service-worker";
import { createFakeScope, type FakeScope, SpecRequest } from "./service-worker.fixture";

const ORIGIN = "https://app.example.com";
const PLAN: PrecachePlan = {
  urls: ["/assets/css/main.0f1e2d3c.css", "/assets/js/main-ABCDEFGH.js", "/assets/svg/sprite.12345678.svg"],
  version: "build-2",
  offlinePath: "/you-are-offline",
};
const STYLESHEET = `${ORIGIN}/assets/css/main.0f1e2d3c.css`;

const NativeRequest = globalThis.Request;

function online(): { scope: FakeScope; network: Response } {
  const network = new Response("from the network");
  const scope = createFakeScope(ORIGIN, async () => network);
  attachPrecache(scope.scope, PLAN);
  return { scope, network };
}

function offline(): FakeScope {
  const scope = createFakeScope(ORIGIN, async () => {
    throw new TypeError("Failed to fetch");
  });
  attachPrecache(scope.scope, PLAN);
  return scope;
}

function navigation(url: string, method = "GET"): Request {
  return new Request(url, { method, mode: "navigate" as RequestMode });
}

beforeEach(() => {
  globalThis.Request = SpecRequest;
});

afterEach(() => {
  globalThis.Request = NativeRequest;
});

describe("attachPrecache install", () => {
  it("opens the cache named by the plan's version", async () => {
    const { scope } = online();
    await scope.install();
    expect(scope.caches.opened).toEqual(["build-2"]);
  });

  it("hands addAll exactly the plan's URLs", async () => {
    const { scope } = online();
    await scope.install();
    expect(scope.caches.cache("build-2").addedAll).toEqual([
      ["/assets/css/main.0f1e2d3c.css", "/assets/js/main-ABCDEFGH.js", "/assets/svg/sprite.12345678.svg"],
    ]);
  });

  it("adds the offline page as a credential-free request at the scope's origin", async () => {
    const { scope } = online();
    await scope.install();
    const added = scope.caches.cache("build-2").added;
    expect(added.map((request) => [request.url, request.credentials])).toEqual([["https://app.example.com/you-are-offline", "omit"]]);
  });

  it("fails the install when addAll rejects", async () => {
    const { scope } = online();
    scope.caches.cache("build-2").addAllFailure = new TypeError("Request failed");
    await expect(scope.install()).rejects.toThrow("Request failed");
  });

  it("fails the install when the offline page cannot be added", async () => {
    const { scope } = online();
    scope.caches.cache("build-2").addFailure = new TypeError("Offline page failed");
    await expect(scope.install()).rejects.toThrow("Offline page failed");
  });
});

describe("attachPrecache activate", () => {
  it("deletes every other cache, keeps the version's, and claims clients only after the deletes settle", async () => {
    const { scope } = online();
    scope.caches.cache("build-1");
    scope.caches.cache("build-2");
    scope.caches.cache("unrelated");
    await scope.activate();
    expect(scope.log).toEqual(["delete:build-1", "delete:unrelated", "claim"]);
    expect(await scope.caches.keys()).toEqual(["build-2"]);
  });
});

describe("attachPrecache fetch", () => {
  it("answers an online navigation with the network's response", async () => {
    const { scope, network } = online();
    const request = navigation(`${ORIGIN}/showcase`);
    expect(await scope.fetch(request)).toBe(network);
    expect(scope.fetched).toEqual([request]);
  });

  it("answers a failed navigation with the offline page cached under the version", async () => {
    const scope = offline();
    const page = new Response("offline page");
    scope.caches.cache("stale").entries.set(`${ORIGIN}/you-are-offline`, new Response("stale offline page"));
    scope.caches.cache("build-2").entries.set(`${ORIGIN}/you-are-offline`, page);
    expect(await scope.fetch(navigation(`${ORIGIN}/showcase`))).toBe(page);
  });

  it("answers a failed navigation with a network error when no offline page is cached", async () => {
    const scope = offline();
    const response = await scope.fetch(navigation(`${ORIGIN}/showcase`));
    expect(response?.type).toBe("error");
  });

  it("serves a cached precached path without touching the network", async () => {
    const { scope } = online();
    const cached = new Response("cached stylesheet");
    scope.caches.cache("build-2").entries.set(STYLESHEET, cached);
    expect(await scope.fetch(new Request(STYLESHEET))).toBe(cached);
    expect(scope.fetched).toEqual([]);
  });

  it("falls through to the network for a precached path not yet cached", async () => {
    const { scope, network } = online();
    const request = new Request(STYLESHEET);
    expect(await scope.fetch(request)).toBe(network);
    expect(scope.fetched).toEqual([request]);
  });

  it("leaves a same-origin GET of a path outside the plan to the browser", () => {
    const { scope } = online();
    expect(scope.fetch(new Request(`${ORIGIN}/assets/fonts/serif.woff2`))).toBeUndefined();
    expect(scope.fetched).toEqual([]);
  });

  it("leaves a POST navigation to the browser", () => {
    const { scope } = online();
    expect(scope.fetch(navigation(`${ORIGIN}/contact`, "POST"))).toBeUndefined();
    expect(scope.fetched).toEqual([]);
  });

  it("leaves a cross-origin GET of a precached path to the browser", () => {
    const { scope } = online();
    expect(scope.fetch(new Request("https://cdn.example.net/assets/css/main.0f1e2d3c.css"))).toBeUndefined();
    expect(scope.fetched).toEqual([]);
  });
});
