import { createEnvRef } from "@y-core/forge/config";
import { v } from "@y-core/forge/validation";

import { secret } from "../../app/secrets";

const clientSecret = secret("AUTH_CLIENT_SECRET");

export const AuthConfigEntries = {
  auth: v.object({
    issuer: v.pipe(v.string(), v.url()),
    // The UUID the auth host registered this app under, never its slug.
    clientId: v.pipe(v.string(), v.uuid()),
    clientSecret: clientSecret.schema,
  }),
};

export const authConfig = { auth: { issuer: createEnvRef("AUTH_ISSUER"), clientId: createEnvRef("AUTH_CLIENT_ID"), clientSecret } };
