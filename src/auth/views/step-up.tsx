/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { AUTH_THEME_LINK_SCOPE } from "@y-core/forge/auth";
import type { FC } from "@y-core/forge/render/jsx";
import { Button, EmptyState } from "@y-core/forge/ui/core";

import type { AuthStepUpContent } from "../model/types";

interface AuthStepUpViewProps {
  readonly content: AuthStepUpContent;
  readonly stepUpHref: string;
}

/** The page a stale step-up is answered with in place of the redirect, linking to the step-up at the auth host. */
export const AuthStepUpView: FC<AuthStepUpViewProps> = ({ content, stepUpHref }) => (
  <div class='mx-auto w-full max-w-2xl px-6 py-24'>
    <EmptyState>
      <EmptyState.Figure class='text-sm font-semibold tracking-widest text-primary uppercase'>{content.figure}</EmptyState.Figure>
      <EmptyState.Title level={1} class='font-serif text-4xl text-balance text-foreground'>
        {content.title}
      </EmptyState.Title>
      <EmptyState.Description class='text-lg'>{content.description}</EmptyState.Description>
      <EmptyState.Actions>
        <Button asChild={true} size='lg'>
          <a href={stepUpHref} data-ref='auth-step-up' data-scope={AUTH_THEME_LINK_SCOPE}>
            {content.actionLabel}
          </a>
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  </div>
);
