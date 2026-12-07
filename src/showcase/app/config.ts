import { v } from "@y-core/forge/validation";

import { secret } from "../../app/secrets";

const webhookSecret = secret("SHOWCASE_WEBHOOK_SECRET");

/** The showcase slice's entries in `AppConfigSchema`, spread into it by the core config. @public */
export const ShowcaseConfigEntries = {
  showcase: v.object({
    // KV refuses a write whose `expirationTtl` is under 60 seconds, so a shorter TTL fails every miss.
    kvCacheTtl: v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(60)),
    webhookSecret: webhookSecret.schema,
  }),
};

/** The showcase slice's entries in `appConfig`, every leaf a string or a declared secret as `createConfig` maps them. @public */
export const showcaseConfig = { showcase: { kvCacheTtl: "60", webhookSecret } };
