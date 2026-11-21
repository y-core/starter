/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { FC } from "@y-core/forge/render/jsx";
import { Button, EmptyState } from "@y-core/forge/ui/core";

import type { AdminForbiddenContent } from "../model/types";

interface AdminForbiddenViewProps {
  readonly content: AdminForbiddenContent;
  readonly accountPath: string;
}

/** The page a signed-in visitor who is not an administrator gets in place of an admin page. */
export const AdminForbiddenView: FC<AdminForbiddenViewProps> = ({ content, accountPath }) => (
  <div class='mx-auto w-full max-w-2xl px-6 py-24'>
    <EmptyState>
      <EmptyState.Figure class='text-sm font-semibold tracking-widest text-primary uppercase'>{content.figure}</EmptyState.Figure>
      <EmptyState.Title level={1} class='font-serif text-4xl text-balance text-foreground'>
        {content.title}
      </EmptyState.Title>
      <EmptyState.Description class='text-lg'>{content.description}</EmptyState.Description>
      <EmptyState.Actions>
        <Button asChild={true} size='lg'>
          <a href={accountPath} data-ref='admin-forbidden-account'>
            {content.actionLabel}
          </a>
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  </div>
);
