/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { defineAction } from "@y-core/forge/app";
import { fragmentResponse } from "@y-core/forge/http";
import { requestLog, serializeError } from "@y-core/forge/logging";
import { renderError } from "@y-core/forge/render/htmx";
import { renderToString } from "@y-core/forge/render/jsx";
import { createMiddleware } from "@y-core/forge/router";
import { rateLimit, requireFormContentType } from "@y-core/forge/security";
import { createSignedObjectUrl } from "@y-core/forge/storage/r2";

import type { AppConfig, AppEnv } from "../../app/types";
import { rateLimitPolicy } from "../../rate-limit/mod";
import { uploadCsrfGuard, uploadOriginGuard } from "../app/middleware";
import { resolveUploadRing } from "../app/signing";
import { createUploadStore } from "../app/store";
import { UPLOAD_BODY_MAX_BYTES, UPLOAD_LINK_SECONDS, UploadSchema } from "../model/schema";
import { uploadsRouteMap } from "../routes";
import { saveUpload } from "../services/objects";
import { UploadLink } from "../views/upload-link";

/** The upload submission, answering a signed download link for the object it stored. */
export const uploadAction = defineAction<typeof UploadSchema, AppEnv, AppConfig>({
  schema: UploadSchema,
  turnstile: {},
  maxBytes: UPLOAD_BODY_MAX_BYTES,
  handle: async (data, c, config) => {
    const log = requestLog.get(c);
    const saved = await saveUpload(createUploadStore(c.env.UPLOADS), data);
    if (!saved.ok) {
      log.error("Upload could not be stored", { error: serializeError(saved.error) });
      return fragmentResponse(renderError("The upload could not be stored. Please try again."), 503);
    }
    const fileUrl = new URL(uploadsRouteMap.file.href(), config.site.url.origin).toString();
    const href = await createSignedObjectUrl(await resolveUploadRing(c), fileUrl, saved.data, { expiresInSeconds: UPLOAD_LINK_SECONDS });
    log.info("Upload stored", { contentType: data.file.type, size: data.file.size });
    return fragmentResponse(await renderToString(<UploadLink href={href} name={saved.data} minutes={UPLOAD_LINK_SECONDS / 60} />));
  },
});

/** The upload route, behind the envelope-only transport guards `BOUNDARIES.md` §2c orders. */
export function createUploadController() {
  return {
    middleware: createMiddleware(requireFormContentType(), uploadOriginGuard, rateLimit<AppEnv>(rateLimitPolicy), uploadCsrfGuard),
    handler: uploadAction,
  };
}
