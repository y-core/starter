/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { FC } from "@y-core/forge/render/jsx";
import { Alert } from "@y-core/forge/ui/core";

import { KV_CACHE } from "../model/showcase.content";
import type { KvCacheReading } from "../model/types";
import { CatalogPanel } from "./catalog";

const FACTS_CLASS = "grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]";

/** The KV cache page body: the stamp `getOrSet` answered and whether it was a hit, or the notice that `SHOWCASE_KV` is not bound. @public */
export const KvCacheDemo: FC<{ reading: KvCacheReading }> = ({ reading }) => {
  const { labels } = KV_CACHE;
  return (
    <div class='mx-auto max-w-5xl min-w-0 flex-1 space-y-6 px-6 py-10 lg:px-10'>
      <h1 class='text-3xl font-bold text-balance text-foreground'>{KV_CACHE.title}</h1>
      <p class='text-sm text-muted-foreground'>{KV_CACHE.lede}</p>
      {reading.bound ? (
        <CatalogPanel id='kv-cache-stamp' title={KV_CACHE.panel.title} description={KV_CACHE.panel.description}>
          <dl class={FACTS_CLASS}>
            <dt class='font-medium text-muted-foreground'>{labels.outcome}</dt>
            <dd class='text-foreground'>{KV_CACHE.outcomes[reading.outcome]}</dd>
            <dt class='font-medium text-muted-foreground'>{labels.cachedAt}</dt>
            <dd class='text-foreground'>{new Date(reading.stamp.cachedAt).toISOString()}</dd>
            <dt class='font-medium text-muted-foreground'>{labels.age}</dt>
            <dd class='text-foreground'>{`${reading.ageSeconds} s`}</dd>
            <dt class='font-medium text-muted-foreground'>{labels.expiresAt}</dt>
            <dd class='text-foreground'>{new Date(reading.stamp.expiresAt).toISOString()}</dd>
          </dl>
        </CatalogPanel>
      ) : (
        <Alert tone='info'>
          <Alert.Title>{KV_CACHE.unbound.title}</Alert.Title>
          <Alert.Description>{KV_CACHE.unbound.description}</Alert.Description>
        </Alert>
      )}
    </div>
  );
};
