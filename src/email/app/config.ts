import { createEnvRef, createRequiredGroup } from "@y-core/forge/config";
import { v } from "@y-core/forge/validation";

import { secret } from "../../app/secrets";

const apiKey = secret("EMAIL_API_KEY");

/** The email slice's entries in `AppConfigSchema`, spread into it by the core config. @public */
export const EmailConfigEntries = {
  // `createRequiredGroup`, not `v.object`: an `EMAIL_TO=` line arrives as `""`, which `v.string()` takes
  // and the mail service then fails on. No defaults — a placeholder that parses mails into the void.
  email: createRequiredGroup({ apiKey: apiKey.schema, apiUrl: v.string(), from: v.string(), senderName: v.string(), to: v.string() }),
};

/** The email slice's entries in `appConfig`, read from the environment the schema above validates. @public */
export const emailConfig = {
  email: {
    apiKey,
    apiUrl: "https://api.mailchannels.net/tx/v1/send",
    from: createEnvRef("EMAIL_FROM"),
    senderName: "Forge Studio",
    to: createEnvRef("EMAIL_TO"),
  },
};
