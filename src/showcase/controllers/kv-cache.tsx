/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";

import { definePage } from "../../app/handlers";
import { showcaseRouteMap } from "../routes";
import { readKvCache } from "../services/kv-cache";
import { KvCacheDemo } from "../views/kv-cache-demo";

export const kvCacheController = definePage(showcaseRouteMap.kvCache, {
  loader: async (c, config) => {
    const reading = await readKvCache(c, { ttl: config.showcase.kvCacheTtl, now: Date.now });
    if (!reading.ok) throw new Error(`showcase KV cache cannot be read: ${reading.error.message}`);
    return reading.data;
  },
  view: (c, _config, state) =>
    renderShell(c, <KvCacheDemo reading={state.data} />, { mount: "showcase", page: "kv-cache", meta: { title: "KV cache", robots: "noindex" } }),
});
