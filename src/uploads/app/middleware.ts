import { getAppContext, contextVar, type Middleware } from "@y-core/forge/context";
import { csrfMinter, csrfProtection } from "@y-core/forge/form";
import { requestLog } from "@y-core/forge/logging";
import { originProtection } from "@y-core/forge/security";
import { validateR2Binding, verifySignedObjectUrl } from "@y-core/forge/storage/r2";

import { originPolicy, resolveCsrfRing } from "../../app/config";
import type { MiddlewareContribution } from "../../app/middleware";
import type { AppConfig, AppEnv } from "../../app/types";
import { UPLOAD_BODY_MAX_BYTES } from "../model/schema";
import { uploadsRouteMap } from "../routes";
import { resolveUploadRing } from "./signing";

/** Fetch-Metadata plus the configured origin allowlist, refusing a request carrying neither header. */
export const uploadOriginGuard: Middleware = originProtection<AppEnv>(originPolicy);

// The CSRF guard parses the body first and the stream cannot be read twice, so its cap must match
// the action's or every upload above forge's default is refused here.
/** The upload route's CSRF check, parsing the multipart body under the upload's own cap. */
export const uploadCsrfGuard: Middleware = csrfProtection({ ring: resolveCsrfRing, subject: false, maxBytes: UPLOAD_BODY_MAX_BYTES });

/** Mints the token `uploadCsrfGuard` accepts, for the form the upload page renders. */
export const mintUploadCsrf = csrfMinter({ ring: resolveCsrfRing, subject: false });

/** The object key a verified download link names, published for the file route's handler. */
export const uploadKeyCtx = contextVar<string>("uploadKey");

/** Refuses a download link whose signature, key id or expiry does not verify, without saying which. */
export const signedUploadGuard: Middleware = async (context, next) => {
  const c = getAppContext<AppEnv, Record<string, string>, AppConfig>(context);
  const verdict = await verifySignedObjectUrl(await resolveUploadRing(context), context.request.url);
  if (!verdict.ok) {
    requestLog.get(c).warn("Signed upload link refused", { reason: verdict.error });
    return new Response("Forbidden", { status: 403 });
  }
  uploadKeyCtx.set(context, verdict.data);
  return next();
};

/** The uploads slice's part of the global chain: the `UPLOADS` bucket check on its two bucket routes. */
export function createUploadsMiddleware(): MiddlewareContribution {
  return { guards: [{ paths: [uploadsRouteMap.submit.href(), uploadsRouteMap.file.href()], guards: [validateR2Binding("UPLOADS")] }] };
}
