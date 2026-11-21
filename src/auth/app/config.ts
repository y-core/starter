import type { AuthSecondFactorKind, AuthSecondFactorRequirement } from "@y-core/forge/auth";
import { env } from "@y-core/forge/config";
import { KeyRingSecretSchema, parseKeyRingSecrets } from "@y-core/forge/crypto/keyring";
import { v } from "@y-core/forge/validation";

// Total rather than partial: a partial record admits `{ passkey: undefined }`, which TypeScript does
// not catch and which `createFactorRegistry` throws on in every request that builds auth services.
/** What this deployment demands of each second factor, `"off"` included. A developer edits this; nothing else does. */
export const SECOND_FACTOR_REQUIREMENTS: Record<AuthSecondFactorKind, AuthSecondFactorRequirement | "off"> = {
  "totp-app": "mandatory",
  passkey: "optional",
};

const KeyRingSchema = v.pipe(KeyRingSecretSchema, v.transform(parseKeyRingSecrets));

/** The auth slice's entries in `AppConfigSchema`, spread into it by the core config. @public */
export const AuthConfigEntries = {
  // `rpId` and `origin` are absent by design: both derive from `site.url`, so a second dev origin
  // needs no further declaration site. `.dev.vars.example` names the three `SITE_ORIGIN` has.
  auth: v.object({
    keyRing: KeyRingSchema,
    sessionSecret: KeyRingSchema,
    // Required: without it forge answers 404 on the approval prompt and both elevate routes, the
    // only path to the administrator role, leaving `/admin/*` mounted but unreachable.
    approvalCode: v.pipe(v.string(), v.minLength(32)),
    rpName: v.optional(v.string(), "Forge Studio"),
  }),
};

/** The auth slice's entries in `appConfig`, read from the environment the schema above validates. @public */
export const authConfig = {
  auth: { keyRing: env("AUTH_KEY_RING"), sessionSecret: env("SESSION_SECRET"), approvalCode: env("ADMIN_APPROVAL_CODE"), rpName: "Forge Studio" },
};
