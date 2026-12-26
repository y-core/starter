/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { requestLog, serializeError } from "@y-core/forge/logging";

import { definePage } from "../../app/handlers";
import type { KvCachePageData } from "../model/types";
import { showcaseRouteMap } from "../routes";
import { readKvCache } from "../services/kv-cache";
import { KvCacheDemo } from "../views/kv-cache-demo";

export const kvCacheController = definePage(showcaseRouteMap.kvCache, {
  cache: "no-store",
  loader: async (c, config): Promise<KvCachePageData> => {
    const reading = await readKvCache(c, { ttl: config.showcase.kvCacheTtl, now: Date.now });
    if (reading.ok) return { failed: false, reading: reading.data };
    requestLog.get(c).error("Showcase KV cache read failed", { error: serializeError(reading.error) });
    return { failed: true };
  },
  view: (c, _config, state) =>
    renderShell(
      c,
      <KvCacheDemo data={state.data} />,
      { mount: "showcase", page: "kv-cache", meta: { title: "KV cache", robots: "noindex" } },
      { status: state.data.failed ? 503 : 200 },
    ),
});
