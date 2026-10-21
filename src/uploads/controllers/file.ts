import { definePage } from "@y-core/forge/app";
import { requestLog, serializeError } from "@y-core/forge/logging";
import { createMiddleware } from "@y-core/forge/router";

import type { AppConfig, AppEnv } from "../../app/types";
import { signedUploadGuard, uploadKeyCtx } from "../app/middleware";
import { createUploadStore } from "../app/store";

/** The download route, serving the object a verified link names as an attachment. */
export function createUploadFileController() {
  return {
    middleware: createMiddleware(signedUploadGuard),
    handler: definePage<AppEnv, AppConfig>({
      cache: "no-store",
      view: async (c) => {
        const served = await createUploadStore(c.env.UPLOADS).serveObject(c.request, uploadKeyCtx.get(c), { contentDisposition: "attachment" });
        if (served.ok) return served.data;
        requestLog.get(c).error("Upload could not be served", { error: serializeError(served.error) });
        return new Response("Service Unavailable", { status: 503 });
      },
    }),
  };
}
