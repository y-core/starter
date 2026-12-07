import type { AuthSecondFactorKind, AuthSecondFactorRequirement } from "@y-core/forge/auth";
import { v } from "@y-core/forge/validation";

import { secret } from "../../app/secrets";

// Total rather than partial: a partial record admits `{ passkey: undefined }`, which TypeScript does
// not catch and which `createFactorRegistry` throws on in every request that builds auth services.
/** What this deployment demands of each second factor, `"off"` included. A developer edits this; nothing else does. */
export const SECOND_FACTOR_REQUIREMENTS: Record<AuthSecondFactorKind, AuthSecondFactorRequirement | "off"> = {
  "totp-app": "mandatory",
  passkey: "optional",
};

const authKey = secret("AUTH_KEY");
const approvalCode = secret("ADMIN_APPROVAL_CODE");

/** The auth slice's entries in `AppConfigSchema`, spread into it by the core config. @public */
export const AuthConfigEntries = {
  // `rpId` and `origin` are absent by design: both derive from `site.url`, so a second dev origin
  // needs no further declaration site; `forge cf dev` sets `SITE_ORIGIN` to the origin it serves.
  auth: v.object({
    keyRing: authKey.schema,
    // Required: without it forge answers 404 on the approval prompt and both elevate routes, the
    // only path to the administrator role, leaving `/admin/*` mounted but unreachable.
    approvalCode: approvalCode.schema,
    rpName: v.optional(v.string(), "Forge Studio"),
  }),
};

/** The auth slice's entries in `appConfig`, read from the environment the schema above validates. @public */
export const authConfig = { auth: { keyRing: authKey, approvalCode, rpName: "Forge Studio" } };
