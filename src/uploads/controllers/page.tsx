/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { readTurnstileKey, renderShell } from "@y-core/forge/app";

import { definePage } from "../../app/handlers";
import { mintUploadCsrf } from "../app/middleware";
import { content } from "../model/uploads.content";
import { uploadsRouteMap } from "../routes";
import { UploadPage } from "../views/upload-page";

/** The upload page, carrying a token minted for the route its form posts to. */
export const uploadPageController = definePage(uploadsRouteMap.page, {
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
