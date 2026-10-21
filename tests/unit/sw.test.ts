import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { assets } from "@assets";

import { createFakeScope, type FakeScope, SpecRequest } from "./service-worker.fixture";

const ORIGIN = "https://app.example.com";
const BUILT_WORKER = new URL("../../public/sw.js", import.meta.url).href;

const NativeRequest = globalThis.Request;
const NativeSelf = globalThis.self;

async function installBuiltWorker(): Promise<FakeScope> {
  const scope = createFakeScope(ORIGIN, async () => new Response("from the network"));
  Object.assign(globalThis, { self: scope.scope });
  await import(BUILT_WORKER);
  await scope.install();
  return scope;
}

let scope: FakeScope;

beforeAll(async () => {
  globalThis.Request = SpecRequest;
  scope = await installBuiltWorker();
});

afterAll(() => {
  globalThis.Request = NativeRequest;
  Object.assign(globalThis, { self: NativeSelf });
});

describe("the built public/sw.js", () => {
  it("precaches the stylesheet, the main bundle and the sprite sheet the manifest maps", async () => {
    const [name] = scope.caches.opened;
    const [urls] = scope.caches.cache(name ?? "").addedAll;
    expect(urls).toContain(assets.path("css/main.css"));
    expect(urls).toContain(assets.path("js/main.js"));
    expect(urls).toContain(assets.path("svg/sprite.svg"));
  });

  it("adds the offline page as a credential-free request at the scope's origin", async () => {
    const [name] = scope.caches.opened;
    const added = scope.caches.cache(name ?? "").added;
    expect(added.map((request) => [request.url, request.credentials])).toEqual([["https://app.example.com/offline", "omit"]]);
  });

  it("names its cache after a non-empty build version", async () => {
    expect(scope.caches.opened).toHaveLength(1);
    expect(scope.caches.opened[0]).not.toBe("");
  });
});
