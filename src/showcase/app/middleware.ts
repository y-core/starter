import type { MiddlewareContribution } from "@y-core/forge/app";
import { createContextVar } from "@y-core/forge/context";
import type { AppContext, Middleware } from "@y-core/forge/context";
import { createKeyRingResolver, importKeyRing } from "@y-core/forge/crypto/keyring";
import type { KeyRingResolver } from "@y-core/forge/crypto/keyring";
import { createRequestLogger } from "@y-core/forge/logging";
import type { LogChannel, LogRecord } from "@y-core/forge/logging";
import { createMethodFilter } from "@y-core/forge/router";
import { createWebhookSigningResolver, parseWebhookSecrets, requireFormContentType, deriveRouteKeySuffix } from "@y-core/forge/security";
import type { RateLimitOptions, WebhookSigning } from "@y-core/forge/security";

import { configStore, originPolicy } from "../../app/config";
import type { AppCsrfScope, AppEnv } from "../../app/types";
import { SHOWCASE_OUTSIDE_FORM, SHOWCASE_PATHS } from "../model/paths";
import { STALE_SENDER_LAG_MS } from "../model/webhooks";

/** The `APP_KEY` ring every R2 objects link is signed and verified with. */
export const objectLinkRing: KeyRingResolver<AppEnv> = (env) => importKeyRing(configStore.get(env).security.appKey);

/** `objectLinkRing`, imported once per env. */
export const resolveObjectLinkRing = createKeyRingResolver(objectLinkRing);

/** The signing page's webhook receiver, and a sender whose clock runs `STALE_SENDER_LAG_MS` behind it. @public */
export interface ShowcaseWebhooks {
  webhooks: WebhookSigning;
  staleWebhooks: WebhookSigning;
}

function webhookSecrets(env: AppEnv) {
  const secret = configStore.get(env).showcase.webhookSecret;
  if (secret === undefined) throw new Error("SHOWCASE_WEBHOOK_SECRET is unset");
  return parseWebhookSecrets(secret);
}

const resolveWebhooks = createWebhookSigningResolver<AppEnv>((env) => ({ secrets: webhookSecrets(env) }));
const resolveStaleWebhooks = createWebhookSigningResolver<AppEnv>((env) => ({
  secrets: webhookSecrets(env),
  now: () => Date.now() - STALE_SENDER_LAG_MS,
}));

/** One receiver and one sender `STALE_SENDER_LAG_MS` behind it per env, built on first use; `null` while `SHOWCASE_WEBHOOK_SECRET` is unset. */
export async function resolveShowcaseWebhooks(c: AppContext<AppEnv>): Promise<ShowcaseWebhooks | null> {
  if (configStore.get(c.env).showcase.webhookSecret === undefined) return null;
  const [webhooks, staleWebhooks] = await Promise.all([resolveWebhooks(c), resolveStaleWebhooks(c)]);
  return { webhooks, staleWebhooks };
}

// The live preview posts on every pause in typing, so its budget is its own binding's looser window
// rather than the strict `RATE_LIMITER`.
const showcaseLimitPolicy = {
  binding: "SHOWCASE_RATE_LIMITER",
  keySuffix: deriveRouteKeySuffix,
  methods: ["POST"],
} satisfies RateLimitOptions<AppEnv>;

const STATE_CHANGING_POSTS = [
  SHOWCASE_PATHS.api.flash,
  SHOWCASE_PATHS.r2ObjectsWrite,
  SHOWCASE_PATHS.d1QueriesWrite,
  SHOWCASE_PATHS.api.turnstileVerify,
];
// The previews render the posted source and store nothing, and a token guards state change (`BOUNDARIES.md` §2b, `INPUT_VALIDATION.md` §3a).
const RENDER_ONLY_POSTS = [SHOWCASE_PATHS.api.markdownPreview, SHOWCASE_PATHS.api.markdownTasks];

// The showcase reads no session, so a token bound to one would make the slice depend on auth.
/** The showcase POSTs' place in the app's CSRF policy. */
export const showcaseCsrf: AppCsrfScope = { unboundPaths: STATE_CHANGING_POSTS, exclude: RENDER_ONLY_POSTS };

/** The showcase's part of the global chain: its POSTs' shape, origin and rate-limit guards, on the optional `SHOWCASE_RATE_LIMITER` whose absence they answer with 503, and the off-site form's origin in form-action. */
export function createShowcaseMiddleware(): MiddlewareContribution<AppEnv> {
  return {
    bindings: [{ name: "SHOWCASE_RATE_LIMITER", methods: ["limit"], label: "a rate-limiter binding", optional: true }],
    guards: [
      {
        paths: [...STATE_CHANGING_POSTS, ...RENDER_ONLY_POSTS],
        shape: [createMethodFilter("POST", requireFormContentType())],
        origin: originPolicy,
        rateLimit: showcaseLimitPolicy,
      },
    ],
    formAction: [SHOWCASE_OUTSIDE_FORM.origin],
  };
}

/** The value the context page's own middleware publishes for its handler to read. */
export const contextStampCtx = createContextVar<string>("showcaseContextStamp");

/** The records the context page's logger has written during this request, in order. */
export const contextRecordsCtx = createContextVar<readonly LogRecord[]>("showcaseContextRecords");

/** Publishes a fixed value on `contextStampCtx` before the context page's handler runs. */
export const stampContext: Middleware = (context, next) => {
  contextStampCtx.set(context, "Set by the route's stampContext middleware");
  return next();
};

/** A request logger for the context page whose only channel holds this request's records in memory. */
export const contextRequestLogger = createRequestLogger<AppEnv>({ prefix: "showcase-context", channels: (c) => [memoryChannelOn(c)] });

function memoryChannelOn(c: AppContext<AppEnv>): LogChannel {
  const records: LogRecord[] = [];
  contextRecordsCtx.set(c, records);
  return { write: (record) => void records.push(record) };
}
