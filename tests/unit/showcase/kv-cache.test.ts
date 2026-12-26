import { describe, expect, it } from "bun:test";

import { createTestContext, createFakeKV } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { readKvCache } from "../../../src/showcase/services/kv-cache";
import { createTestEnv } from "../../env";

const START = 1_795_348_800_000;

function cacheAt(start: number) {
  let clock = start;
  const now = () => clock;
  const kv = createFakeKV(undefined, { now });
  const c = createTestContext<AppEnv>(new Request("https://example.com/showcase/platform/kv"), { env: createTestEnv({ SHOWCASE_KV: kv }) });
  return {
    kv,
    read: () => readKvCache(c, { ttl: 60, now }),
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe("readKvCache", () => {
  it("misses on the first read and writes the stamp, then hits it unchanged as it ages", async () => {
    const cache = cacheAt(START);

    expect(await cache.read()).toEqual({
      ok: true,
      data: { bound: true, outcome: "miss", stamp: { cachedAt: 1_795_348_800_000, expiresAt: 1_795_348_860_000 }, ageSeconds: 0 },
    });
    cache.advance(30_000);
    expect(await cache.read()).toEqual({
      ok: true,
      data: { bound: true, outcome: "hit", stamp: { cachedAt: 1_795_348_800_000, expiresAt: 1_795_348_860_000 }, ageSeconds: 30 },
    });
  });

  it("writes the stamp under the showcase prefix with the TTL as its expiry", async () => {
    const cache = cacheAt(START);
    await cache.read();

    expect(await cache.kv.list()).toEqual({
      keys: [{ name: "showcase||kv-cache-stamp", metadata: undefined, expiration: 1_795_348_860 }],
      list_complete: true,
    });
  });

  it("misses again once the clock passes the TTL, writing a fresh stamp", async () => {
    const cache = cacheAt(START);
    await cache.read();
    cache.advance(61_000);

    expect(await cache.read()).toEqual({
      ok: true,
      data: { bound: true, outcome: "miss", stamp: { cachedAt: 1_795_348_861_000, expiresAt: 1_795_348_921_000 }, ageSeconds: 0 },
    });
  });

  it("answers unbound rather than throwing when SHOWCASE_KV is absent", async () => {
    const c = createTestContext<AppEnv>(new Request("https://example.com/showcase/platform/kv"), { env: {} as AppEnv });

    expect(await readKvCache(c, { ttl: 60, now: () => START })).toEqual({ ok: true, data: { bound: false } });
  });
});
