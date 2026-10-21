import type { Forge } from "@y-core/forge/app";
import { createController } from "@y-core/forge/router";

import type { PrimaryNav } from "../app/nav";
import type { AppEnv } from "../app/types";
import { createUploadFileController } from "./controllers/file";
import { uploadPageController } from "./controllers/page";
import { createUploadController } from "./controllers/submit";
import { uploadsRouteMap } from "./routes";

/** Mounts the uploads slice on the app and contributes its bar link. */
export function registerUploads(app: Forge<AppEnv>, primaryNav: PrimaryNav): void {
  app.map(
    uploadsRouteMap,
    createController(uploadsRouteMap, {
      actions: { page: uploadPageController, submit: createUploadController(), file: createUploadFileController() },
    }),
  );
  primaryNav.contribute({ items: [{ label: "Uploads", href: "uploads" }], hrefs: { uploads: uploadsRouteMap.page.href() } });
}
