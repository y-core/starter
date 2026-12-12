/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { FC } from "@y-core/forge/render/jsx";
import { Button, EmptyState } from "@y-core/forge/ui/core";

import type { AuthRefusalContent } from "../model/types";

interface AuthRefusalViewProps {
  readonly content: AuthRefusalContent;
  readonly actionHref: string;
  readonly actionRef: string;
}

/** The page a refused visitor gets in place of the one they asked for, with the one way on it offers. */
export const AuthRefusalView: FC<AuthRefusalViewProps> = ({ content, actionHref, actionRef }) => (
  <div class='mx-auto w-full max-w-2xl px-6 py-24'>
    <EmptyState>
      <EmptyState.Figure class='text-sm font-semibold tracking-widest text-primary uppercase'>{content.figure}</EmptyState.Figure>
      <EmptyState.Title level={1} class='font-serif text-4xl text-balance text-foreground'>
        {content.title}
      </EmptyState.Title>
      <EmptyState.Description class='text-lg'>{content.description}</EmptyState.Description>
      <EmptyState.Actions>
        <Button asChild={true} size='lg'>
          <a href={actionHref} data-ref={actionRef}>
            {content.actionLabel}
          </a>
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  </div>
);
