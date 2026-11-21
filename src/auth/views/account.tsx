/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import type { AuthSecurityEvent } from "@y-core/forge/auth";
import { AuthFactorsTrigger, AuthSignout, SecurityEventListView } from "@y-core/forge/auth/web";
import type { FC } from "@y-core/forge/render/jsx";
import { Badge, Button, Card, Separator } from "@y-core/forge/ui/core";

/** What the signed-in landing page renders. */
interface AccountViewProps {
  readonly email: string;
  readonly emailVerifiedAt: number | null;
  readonly createdAt: number | null;
  readonly factorsPath: string;
  readonly emailChangePath: string;
  readonly sessionsPath: string;
  /** `null` where the visitor is not certain to hold an authenticator app to replace. */
  readonly totpReplacePath: string | null;
  readonly signoutPath: string;
  readonly signoutToken: string;
  /** Newest first. */
  readonly events: readonly AuthSecurityEvent[];
}

/** One stored millisecond as a UTC date, machine-readable in the attribute and readable in the text. */
const AccountDate: FC<{ at: number }> = ({ at }) => {
  const moment = new Date(at).toISOString();
  return (
    <time datetime={moment} class='tabular-nums'>
      {moment.slice(0, 10)}
    </time>
  );
};

/** The page a completed sign-in lands on: who you are, what signs you in, the action that ends the session, and what has happened to the account. */
export const AccountView: FC<AccountViewProps> = ({
  email,
  emailVerifiedAt,
  createdAt,
  factorsPath,
  emailChangePath,
  sessionsPath,
  totpReplacePath,
  signoutPath,
  signoutToken,
  events,
}) => (
  <>
    <Card class='mx-auto w-full max-w-xl'>
      <Card.Header>
        <Card.Title>
          <h1 class='text-xl'>Your account</h1>
        </Card.Title>
        <Card.Description>
          Signed in as <span data-ref='account-email'>{email}</span>
        </Card.Description>
        <Card.Action>
          {emailVerifiedAt === null ? (
            <Badge tone='warning' data-ref='account-verified'>
              Address unverified
            </Badge>
          ) : (
            <Badge tone='success' data-ref='account-verified'>
              Address verified
            </Badge>
          )}
        </Card.Action>
      </Card.Header>
      <Card.Content class='flex flex-col gap-6'>
        {createdAt === null ? null : (
          <p data-ref='account-created' class='max-w-prose text-sm text-pretty text-muted-foreground'>
            This account was created <AccountDate at={createdAt} />.
          </p>
        )}
        {/* The panel is fetched rather than rendered here: reading every factor costs a store round
          trip per offered kind, which a landing page should not pay before anyone asks for it. */}
        <AuthFactorsTrigger loadPath={factorsPath} />
        <Separator />
        <div class='flex flex-wrap gap-3'>
          <Button asChild tone='neutral' appearance='outline' size='sm'>
            <a href={emailChangePath} data-ref='account-email-change'>
              Change your email address
            </a>
          </Button>
          <Button asChild tone='neutral' appearance='outline' size='sm'>
            <a href={sessionsPath} data-ref='account-sessions'>
              Where you're signed in
            </a>
          </Button>
          {totpReplacePath === null ? null : (
            <Button asChild tone='neutral' appearance='outline' size='sm'>
              <a href={totpReplacePath} data-ref='account-totp-replace'>
                Replace your authenticator app
              </a>
            </Button>
          )}
        </div>
      </Card.Content>
      <Card.Footer>
        <AuthSignout action={signoutPath} csrfToken={signoutToken} />
      </Card.Footer>
    </Card>
    <SecurityEventListView rows={events} level={2} />
  </>
);
