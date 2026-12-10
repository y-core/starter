import { createEnvRef, createRequiredGroup } from "@y-core/forge/config";
import { createMailChannelsConfigSchema } from "@y-core/forge/services/mail";
import { v } from "@y-core/forge/validation";

import { secret } from "../../app/secrets";

const apiKey = secret("EMAIL_API_KEY");

/** The email slice's entries in `AppConfigSchema`, spread into it by the core config. @public */
export const EmailConfigEntries = {
  email: v.intersect([createMailChannelsConfigSchema({ apiKey: apiKey.schema }), createRequiredGroup({ to: v.pipe(v.string(), v.email()) })]),
};

/** The email slice's entries in `appConfig`, read from the environment the schema above validates. @public */
export const emailConfig = { email: { apiKey, from: createEnvRef("EMAIL_FROM"), to: createEnvRef("EMAIL_TO") } };
