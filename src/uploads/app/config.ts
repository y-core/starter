import { env } from "@y-core/forge/config";
import { CsrfConfigSchema } from "@y-core/forge/form";
import { v } from "@y-core/forge/validation";

/** The uploads slice's entries in `AppConfigSchema`, spread into it by the core config. @public */
export const UploadsConfigEntries = { uploads: v.object({ signedUrlKeyRing: CsrfConfigSchema.entries.secret }) };

/** The uploads slice's entries in `appConfig`, read from the environment the schema above validates. @public */
export const uploadsConfig = { uploads: { signedUrlKeyRing: env("SIGNED_URL_KEY_RING") } };
