/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { definePage, readTurnstileKey, renderShell } from "@y-core/forge/app";

import type { AppConfig, AppEnv } from "../../app/types";
import { mintUploadCsrf } from "../app/middleware";
import type { UploadPageData } from "../model/types";
import { content } from "../model/uploads.content";
import { uploadsRouteMap } from "../routes";
import { UploadPage } from "../views/upload-page";

/** The upload page, carrying a token minted for the route its form posts to. */
export const uploadPageController = definePage<AppEnv, AppConfig, UploadPageData>({
  cache: "no-store",
  loader: async (c) => ({
    csrfToken: await mintUploadCsrf(c, uploadsRouteMap.submit.href()),
    turnstileSiteKey: await readTurnstileKey(c, "siteKey"),
  }),
  view: (c, _config, state) =>
    renderShell(c, <UploadPage content={content} data={state.data} />, {
      mount: "app",
      page: "uploads",
      meta: { title: "Uploads", robots: "noindex" },
    }),
});
