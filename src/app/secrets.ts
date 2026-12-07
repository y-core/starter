/** Every secret this Worker reads, declared once: forge's tooling, gate and `secret()` all read this module's default export. */

import { APPROVAL_TTL_MS, AUTH_OTP_TTL_MS } from "@y-core/forge/auth"; /* feature:auth */
import { defineSecrets } from "@y-core/forge/config";
import { CSRF_MAX_AGE_MS_DEFAULT } from "@y-core/forge/form";
import { WebhookSecretSchema } from "@y-core/forge/security"; /* feature:showcase */
import { ANONYMOUS_SESSION_MAX_AGE_SECONDS_DEFAULT } from "@y-core/forge/session"; /* feature:auth */
import { MAX_SIGNED_URL_LIFETIME } from "@y-core/forge/storage/r2"; /* feature:showcase */
import { FLASH_MAX_AGE_SECONDS_DEFAULT } from "@y-core/forge/ui/server"; /* feature:showcase */
import { v } from "@y-core/forge/validation";

const OPENSSL_HEX = "generate one with `openssl rand -hex 32`";

// The `ttl` list is every lifetime a value signed under the root carries; a rotation waits out the longest.
const secrets = defineSecrets({
  APP_KEY: {
    kind: "root",
    domain: "app",
    guards: [
      {
        kind: "ttl",
        ttlMs: [
          CSRF_MAX_AGE_MS_DEFAULT,
          ANONYMOUS_SESSION_MAX_AGE_SECONDS_DEFAULT * 1000, // feature:auth
          APPROVAL_TTL_MS, // feature:auth
          FLASH_MAX_AGE_SECONDS_DEFAULT * 1000, // feature:showcase
          MAX_SIGNED_URL_LIFETIME * 1000, // feature:showcase
        ],
      },
      { kind: "at-rest" },
    ],
  },
  // feature:auth:begin
  AUTH_KEY: { kind: "root", domain: "auth", guards: [{ kind: "ttl", ttlMs: [AUTH_OTP_TTL_MS] }, { kind: "at-rest" }] },
  ADMIN_APPROVAL_CODE: {
    kind: "provided",
    source: `the code an account presents to claim the first administrator role — ${OPENSSL_HEX}`,
    schema: v.pipe(v.string(), v.minLength(32)),
  },
  // feature:auth:end
  // feature:email:begin
  EMAIL_API_KEY: { kind: "provided", source: "an API key from the MailChannels console", schema: v.string(), host: "api.mailchannels.net" },
  // feature:email:end
  // feature:turnstile:begin
  TURNSTILE_SECRET_KEY: {
    kind: "provided",
    source: "the Turnstile widget's settings in the Cloudflare dashboard",
    schema: v.string(),
    host: "challenges.cloudflare.com",
  },
  TURNSTILE_SITE_KEY: { kind: "provided", source: "the Turnstile widget's settings in the Cloudflare dashboard", schema: v.string() },
  // feature:turnstile:end
  // feature:showcase:begin
  SHOWCASE_WEBHOOK_SECRET: {
    kind: "provided",
    source: 'the signing page\'s sample webhook secret — generate one with `echo "whsec_$(openssl rand -base64 32)"`',
    schema: WebhookSecretSchema,
  },
  // feature:showcase:end
  HEALTH_SECRET: {
    kind: "provided",
    source: `the header value an uptime monitor sends to the deep health check — ${OPENSSL_HEX}`,
    schema: v.pipe(v.string(), v.minLength(32)),
  },
});

export const { secret } = secrets;
export default secrets;
