/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { AuthStoreError } from "@y-core/forge/auth";
import type { AuthEmailChangeInspect } from "@y-core/forge/auth";
import { EmailChangeConfirmView } from "@y-core/forge/auth/web";
import type { AppContext } from "@y-core/forge/context";
import { issueCsrfToken } from "@y-core/forge/form";
import { requestLog } from "@y-core/forge/logging";
import type { JSXNode } from "@y-core/forge/render/jsx";
import { v } from "@y-core/forge/validation";

import { defineAction, definePage } from "../../../app/handlers";
import type { AppEnv } from "../../../app/types";
import { resolveAuthRequestServices } from "../../app/auth";
import { authPageRouteMap } from "../../routes";

/** Forge's outcome by stage, with a store being down and a link a newer one replaced told apart from any other refusal. */
type EmailChangeOutcome =
  | { outcome: "moved" }
  | { outcome: "forwarded"; sentTo: string }
  | { outcome: "unavailable" }
  | { outcome: "stale" }
  | { outcome: "refused" };

type EmailChangeLinkData = { outcome: "open"; token: string; link: AuthEmailChangeInspect; csrfToken: string } | EmailChangeOutcome;

const STATUS: Record<EmailChangeLinkData["outcome"], number> = {
  open: 200,
  moved: 200,
  forwarded: 200,
  unavailable: 503,
  stale: 409,
  refused: 400,
};

const MOVED = "Your email address has been changed. Sign in again to continue.";
const UNAVAILABLE = "Something went wrong on our side. Try the link again in a few minutes.";
const STALE = "This link was replaced by a newer request — use the latest email.";
const REFUSED = "That confirmation link is no longer valid. Request the change again from your account.";

const EmailChangeConfirmSchema = v.strictObject({ token: v.pipe(v.string(), v.nonEmpty()) });

function copy(data: EmailChangeOutcome): string {
  if (data.outcome === "moved") return MOVED;
  if (data.outcome === "forwarded") return `Check ${data.sentTo} for the last link, and open it to finish the change.`;
  if (data.outcome === "stale") return STALE;
  return data.outcome === "unavailable" ? UNAVAILABLE : REFUSED;
}

function renderEmailChange(c: AppContext<AppEnv>, data: EmailChangeLinkData): Promise<Response> {
  const body: JSXNode =
    data.outcome === "open" ? (
      <EmailChangeConfirmView
        {...data.link}
        token={data.token}
        submitPath={authPageRouteMap.authEmailConfirmSubmit.href()}
        csrfToken={data.csrfToken}
      />
    ) : (
      <>
        <h1 class='font-serif text-2xl font-semibold text-balance'>Email change</h1>
        <p class='text-muted-foreground'>{copy(data)}</p>
      </>
    );
  return renderShell(
    c,
    <div class='mx-auto flex max-w-md flex-col gap-4 px-6 py-16'>{body}</div>,
    { mount: "app", page: "email-change-confirm", meta: { title: "Email change", robots: "noindex" } },
    { status: STATUS[data.outcome] },
  );
}

/** Splits forge's failure into a store outage and a refusal of the link, logging forge's code and never the address. */
function refusal(c: AppContext<AppEnv>, error: string | AuthStoreError): EmailChangeOutcome {
  const code = error instanceof AuthStoreError ? error.code : error;
  if (code === "unavailable" || error instanceof AuthStoreError) {
    requestLog.get(c).error("Email change confirmation could not reach the store", { reason: code });
    return { outcome: "unavailable" };
  }
  requestLog.get(c).warn("Email change confirmation refused", { reason: code });
  return code === "stale" ? { outcome: "stale" } : { outcome: "refused" };
}

// The GET only reads the link: a mail client's scanner opens it before its owner does, so the move
// waits for the form's POST. The address is rendered to the link's holder by design.
export const emailChangeConfirmController = definePage(authPageRouteMap.authEmailConfirm, {
  cache: "no-store",
  loader: async (c, _config): Promise<EmailChangeLinkData> => {
    // The token alone: a mail client may append tracking parameters a strict parse of the whole query would refuse.
    const query = v.safeParse(EmailChangeConfirmSchema, { token: c.url.searchParams.get("token") ?? undefined });
    if (!query.success) return { outcome: "refused" };
    const { token } = query.output;

    const services = await resolveAuthRequestServices(c);
    const link = await services.emailChange.inspect(token, Date.now());
    if (!link.ok) return refusal(c, link.error);
    return { outcome: "open", token, link: link.data, csrfToken: await issueCsrfToken(c, authPageRouteMap.authEmailConfirmSubmit.href()) };
  },
  view: (c, _config, state) => renderEmailChange(c, state.data),
});

/** Burns the link the confirmation form posts back, and moves the account or forwards the last link. */
export const emailChangeConfirmAction = defineAction(authPageRouteMap.authEmailConfirmSubmit, {
  schema: EmailChangeConfirmSchema,
  onValidationError: (_issues, c) => renderEmailChange(c, { outcome: "refused" }),
  handle: async ({ token }, c) => {
    const services = await resolveAuthRequestServices(c);
    const outcome = await services.emailChange.confirm(token, Date.now());
    if (!outcome.ok) return renderEmailChange(c, refusal(c, outcome.error));
    if (outcome.data.status === "forwarded") return renderEmailChange(c, { outcome: "forwarded", sentTo: outcome.data.sentTo });
    return renderEmailChange(c, { outcome: "moved" });
  },
});

/** The confirmation form's POST; content type, origin, the rate limit and CSRF ride on the global auth groups. */
export const emailChangeConfirmSubmitController = emailChangeConfirmAction;
