/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { Button, EmptyState } from "@y-core/forge/ui/core";

import { routes } from "../routes";

/** The page a navigation falls back to when the service worker cannot reach the network. */
export function OfflineView() {
  return (
    <main id='main-content' class='mx-auto w-full max-w-2xl px-6 py-24'>
      <EmptyState>
        <EmptyState.Title level={1} class='font-serif text-4xl text-balance text-foreground'>
          You are offline
        </EmptyState.Title>
        <EmptyState.Description class='text-lg'>This page needs a connection. Reconnect and try again.</EmptyState.Description>
        <EmptyState.Actions>
          <Button asChild={true} size='lg'>
            <a href={routes.home.href()}>Return home</a>
          </Button>
        </EmptyState.Actions>
      </EmptyState>
    </main>
  );
}
