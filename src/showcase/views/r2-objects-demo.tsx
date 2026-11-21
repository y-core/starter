/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { FC } from "@y-core/forge/render/jsx";
import { Alert, Button, Form, Link } from "@y-core/forge/ui/core";

import { SHOWCASE_PATHS } from "../model/paths";
import { R2_OBJECTS } from "../model/showcase.content";
import type { R2ObjectReading } from "../model/types";
import { CatalogPanel } from "./catalog";

const FACTS_CLASS = "grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]";

/** The R2 objects page body: the button that writes the object, then its facts and a signed link, or the notice that none is stored yet. @public */
export const R2ObjectsDemo: FC<{ reading: R2ObjectReading; csrfToken: string }> = ({ reading, csrfToken }) => {
  const { labels } = R2_OBJECTS;
  return (
    <div class='mx-auto max-w-5xl min-w-0 flex-1 space-y-6 px-6 py-10 lg:px-10'>
      <h1 class='text-3xl font-bold text-balance text-foreground'>{R2_OBJECTS.title}</h1>
      <p class='text-sm text-muted-foreground'>{R2_OBJECTS.lede}</p>
      <Form action={SHOWCASE_PATHS.r2ObjectsWrite} method='post' csrfToken={csrfToken}>
        <Button type='submit' tone='neutral' appearance='outline' size='sm'>
          {R2_OBJECTS.write}
        </Button>
      </Form>
      {reading.stored ? (
        <CatalogPanel id='r2-object' title={R2_OBJECTS.panel.title} description={R2_OBJECTS.panel.description}>
          <dl class={FACTS_CLASS}>
            <dt class='font-medium text-muted-foreground'>{labels.key}</dt>
            <dd class='text-foreground'>{reading.key}</dd>
            <dt class='font-medium text-muted-foreground'>{labels.size}</dt>
            <dd class='text-foreground'>{`${reading.size} bytes`}</dd>
            <dt class='font-medium text-muted-foreground'>{labels.expiresAt}</dt>
            <dd class='text-foreground'>{new Date(reading.expiresAt).toISOString()}</dd>
          </dl>
          <Link href={reading.link}>{R2_OBJECTS.download}</Link>
        </CatalogPanel>
      ) : (
        <Alert tone='info'>
          <Alert.Title>{R2_OBJECTS.empty.title}</Alert.Title>
          <Alert.Description>{R2_OBJECTS.empty.description}</Alert.Description>
        </Alert>
      )}
    </div>
  );
};
