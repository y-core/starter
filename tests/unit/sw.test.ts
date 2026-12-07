import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { assets } from "@assets";
import type { ExtendableEventLike, ServiceWorkerScope } from "@y-core/forge/assets/client";
import { createFakeCacheStorage } from "@y-core/forge/testing";

const ORIGIN = "https://app.example.com";
const BUILT_WORKER = new URL("../../public/sw.js", import.meta.url).href;

const NativeSelf = globalThis.self;

const caches = createFakeCacheStorage({ baseUrl: ORIGIN, fetch: async (request) => new Response(request.url) });

const lifecycle = new Map<string, ((event: ExtendableEventLike) => void)[]>();

/** Dispatches `type` to every listener the built worker added for it and awaits what they extended. */
async function dispatchLifecycle(type: "install" | "activate"): Promise<void> {
  const waited: Promise<unknown>[] = [];
  for (const listener of lifecycle.get(type) ?? []) listener({ waitUntil: (promise) => waited.push(promise) });
  if (waited.length === 0) throw new Error(`the built worker extended no ${type}`);
  await Promise.all(waited);
}

/** Imports the built worker against a scope at `ORIGIN` and runs its install handler to completion. */
async function installBuiltWorker(): Promise<void> {
  const scope: ServiceWorkerScope = {
    caches,
    clients: { claim: async () => {} },
    registration: { scope: `${ORIGIN}/` },
    location: { href: `${ORIGIN}/sw.js` },
    fetch: async () => new Response("from the network"),
    addEventListener(type: string, listener: (event: never) => void) {
      lifecycle.set(type, [...(lifecycle.get(type) ?? []), listener as (event: ExtendableEventLike) => void]);
    },
  };
  Object.assign(globalThis, { self: scope });
  await import(BUILT_WORKER);
  await dispatchLifecycle("install");
}

beforeAll(installBuiltWorker);

afterAll(() => {
  Object.assign(globalThis, { self: NativeSelf });
});

describe("the built public/sw.js", () => {
  it("installs one cache, named after the build's SHA-256 digest of what it deploys", async () => {
    const names = await caches.keys();
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/ [0-9a-f]{64}$/);
  });

  it("precaches the stylesheet, the main bundle, the sprite sheet the manifest maps, and the offline page", async () => {
    const [name] = await caches.keys();
    const cache = await caches.open(name ?? "");
    for (const path of [assets.path("css/main.css"), assets.path("js/main.js"), assets.path("svg/sprite.svg"), "/offline"]) {
      expect(await cache.match(`${ORIGIN}${path}`)).toBeDefined();
    }
  });

  it("deletes the previous worker's bare-digest cache on activate and keeps the forge-precache caches", async () => {
    const [installed] = await caches.keys();
    const otherScope = `forge-precache ${ORIGIN}/admin/ v1`;
    await caches.open("0123456789abcdef0123456789abcdef");
    await caches.open(otherScope);
    try {
      await dispatchLifecycle("activate");
      expect((await caches.keys()).toSorted()).toEqual([installed ?? "", otherScope].toSorted());
    } finally {
      // The gate randomizes test order, so leave the one installed cache the other tests read.
      await caches.delete(otherScope);
      await caches.delete("0123456789abcdef0123456789abcdef");
    }
  });
});
