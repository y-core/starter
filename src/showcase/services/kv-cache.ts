import type { AppContext } from "@y-core/forge/context";
import { ok } from "@y-core/forge/result";
import type { Result } from "@y-core/forge/result";
import { createJsonCodec, resolveKVStore } from "@y-core/forge/storage/kv";

import type { AppEnv } from "../../app/types";
import type { KvCacheReading, KvCacheStamp } from "../model/types";

const STAMP_KEY = "kv-cache-stamp";

/** Reads the KV cache page's stamp through `getOrSet`, writing a fresh one under `ttl` seconds on a miss, or answers that `SHOWCASE_KV` is not bound. */
export async function readKvCache(c: AppContext<AppEnv>, { ttl, now }: { ttl: number; now: () => number }): Promise<Result<KvCacheReading>> {
  const store = resolveKVStore<AppEnv, KvCacheStamp>(c, {
    binding: (cc) => cc.env.SHOWCASE_KV,
    required: false,
    store: { prefix: "showcase", codec: createJsonCodec<KvCacheStamp>() },
  });
  if (store === null) return ok({ bound: false });

  let outcome: "hit" | "miss" = "hit";
  const stamp = await store.getOrSet(
    STAMP_KEY,
    () => {
      outcome = "miss";
      const cachedAt = now();
      return { cachedAt, expiresAt: cachedAt + ttl * 1000 };
    },
    { ttl },
  );
  if (!stamp.ok) return stamp;
  return ok({ bound: true, outcome, stamp: stamp.data, ageSeconds: Math.floor((now() - stamp.data.cachedAt) / 1000) });
}
