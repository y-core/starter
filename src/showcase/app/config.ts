import { env } from "@y-core/forge/config";
import { KeyRingSecretSchema } from "@y-core/forge/crypto/keyring";
import { WebhookSecretSchema } from "@y-core/forge/security";
import { v } from "@y-core/forge/validation";

/** The showcase slice's entries in `AppConfigSchema`, spread into it by the core config. @public */
export const ShowcaseConfigEntries = {
  showcase: v.object({
    // KV refuses a write whose `expirationTtl` is under 60 seconds, so a shorter TTL fails every miss.
    kvCacheTtl: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(60)),
    signedUrlKeyRing: KeyRingSecretSchema,
    webhookSecret: WebhookSecretSchema,
  }),
};

/** The showcase slice's entries in `appConfig`, every leaf a string as `createConfig` maps them. @public */
export const showcaseConfig = {
  showcase: { kvCacheTtl: "60", signedUrlKeyRing: env("SHOWCASE_SIGNED_URL_KEY_RING"), webhookSecret: env("SHOWCASE_WEBHOOK_SECRET") },
};
