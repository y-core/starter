/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { FC } from "@y-core/forge/render/jsx";

import { CONTEXT_LOGGING } from "../model/showcase.content";
import type { ContextReading } from "../model/types";
import { CatalogPanel } from "./catalog";

const FACTS_CLASS = "grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]";

const shown = (value: unknown): string => (typeof value === "string" ? value : JSON.stringify(value));

/** The context page body: the pattern, segment and context variable the handler read, then each record its logger wrote. @public */
export const ContextDemo: FC<{ reading: ContextReading }> = ({ reading }) => {
  const { labels } = CONTEXT_LOGGING;
  return (
    <div class='mx-auto max-w-5xl min-w-0 flex-1 space-y-6 px-6 py-10 lg:px-10'>
      <h1 class='text-3xl font-bold text-balance text-foreground'>{CONTEXT_LOGGING.title}</h1>
      <p class='text-sm text-muted-foreground'>{CONTEXT_LOGGING.lede}</p>
      <CatalogPanel id='context-facts' title={CONTEXT_LOGGING.panel.title} description={CONTEXT_LOGGING.panel.description}>
        <dl class={FACTS_CLASS}>
          <dt class='font-medium text-muted-foreground'>{labels.pattern}</dt>
          <dd class='font-mono text-foreground'>{reading.pattern}</dd>
          <dt class='font-medium text-muted-foreground'>{labels.sample}</dt>
          <dd class='text-foreground'>{reading.sample ?? CONTEXT_LOGGING.noSample}</dd>
          <dt class='font-medium text-muted-foreground'>{labels.stamp}</dt>
          <dd class='text-foreground'>{reading.stamp}</dd>
        </dl>
      </CatalogPanel>
      <CatalogPanel id='context-records' title={CONTEXT_LOGGING.records.title} description={CONTEXT_LOGGING.records.description}>
        <ol class='space-y-4'>
          {reading.records.map((record) => (
            <li class='space-y-2' data-log-record>
              <p class='text-sm font-medium text-foreground'>{`${record.level} · ${record.prefix} · ${record.message}`}</p>
              <dl class={FACTS_CLASS}>
                {Object.entries(record.data ?? {}).map(([key, value]) => (
                  <>
                    <dt class='font-mono text-muted-foreground'>{key}</dt>
                    <dd class='font-mono text-foreground'>{shown(value)}</dd>
                  </>
                ))}
              </dl>
            </li>
          ))}
        </ol>
      </CatalogPanel>
    </div>
  );
};
