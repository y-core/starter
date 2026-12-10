import { createEnvRef } from "@y-core/forge/config";
import { v } from "@y-core/forge/validation";

import { secret } from "../../app/secrets";

const clientSecret = secret("AUTH_CLIENT_SECRET");

/** The auth slice's entries in `AppConfigSchema`, spread into it by the core config. @public */
export const AuthConfigEntries = {
  auth: v.object({
    issuer: v.pipe(v.string(), v.url()),
    // The UUID the auth host registered this app under, never its slug.
    clientId: v.pipe(v.string(), v.uuid()),
    clientSecret: clientSecret.schema,
  }),
};

/** The auth slice's entries in `appConfig`, read from the environment the schema above validates. @public */
export const authConfig = { auth: { issuer: createEnvRef("AUTH_ISSUER"), clientId: createEnvRef("AUTH_CLIENT_ID"), clientSecret } };
