/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { FC } from "@y-core/forge/render/jsx";
import { Alert } from "@y-core/forge/ui/core";

import { KV_CACHE } from "../model/showcase.content";
import type { KvCachePageData, KvCacheReading } from "../model/types";
import { CatalogPanel, factsClass } from "./catalog";

const CachedStamp: FC<{ reading: KvCacheReading }> = ({ reading }) => {
  const { labels } = KV_CACHE;
  return reading.bound ? (
    <CatalogPanel id='kv-cache-stamp' title={KV_CACHE.panel.title} description={KV_CACHE.panel.description}>
      <dl class={factsClass}>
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
  );
};

export const KvCacheDemo: FC<{ data: KvCachePageData }> = ({ data }) => (
  <div class='mx-auto max-w-5xl min-w-0 flex-1 space-y-6 px-6 py-10 lg:px-10'>
    <h1 class='text-3xl font-bold text-balance text-foreground'>{KV_CACHE.title}</h1>
    <p class='text-sm text-muted-foreground'>{KV_CACHE.lede}</p>
    {data.failed ? (
      <Alert tone='destructive'>
        <Alert.Title>{KV_CACHE.failed.title}</Alert.Title>
        <Alert.Description>{KV_CACHE.failed.description}</Alert.Description>
      </Alert>
    ) : (
      <CachedStamp reading={data.reading} />
    )}
  </div>
);
