/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { issueCsrfToken } from "@y-core/forge/form";
import { createRedirectResponse } from "@y-core/forge/http";
import { requestLog, serializeError } from "@y-core/forge/logging";
import { createMiddleware } from "@y-core/forge/router";
import { signedObjectKey, createSignedObjectGuard, validateR2Binding } from "@y-core/forge/storage/r2";
import { v } from "@y-core/forge/validation";

import { defineAction, definePage } from "../../app/handlers";
import type { AppEnv } from "../../app/types";
import { objectLinkRing, resolveObjectLinkRing } from "../app/middleware";
import { showcaseRouteMap } from "../routes";
import { readObjectWithLink, serveStoredObject, writeShowcaseObject } from "../services/r2-objects";
import { R2ObjectsDemo } from "../views/r2-objects-demo";

/** The R2 objects page, behind the `SHOWCASE_BUCKET` check, reading the stored object and signing a fresh link to it. */
export function createR2ObjectsController() {
  return {
    middleware: createMiddleware(validateR2Binding("SHOWCASE_BUCKET")),
    handler: definePage(showcaseRouteMap.r2Objects, {
      cache: "no-store",
      loader: async (c, config) => {
        const linkBase = new URL(showcaseRouteMap.r2ObjectsDownload.href(), config.site.url.origin).toString();
        const reading = await readObjectWithLink(c, { ring: await resolveObjectLinkRing(c), linkBase });
        if (!reading.ok) throw new Error(`showcase R2 object cannot be read: ${reading.error.message}`);
        return { reading: reading.data, csrfToken: await issueCsrfToken(c, showcaseRouteMap.r2ObjectsWrite.href()) };
      },
      view: (c, _config, state) =>
        renderShell(c, <R2ObjectsDemo reading={state.data.reading} csrfToken={state.data.csrfToken} />, {
          mount: "showcase",
          page: "r2-objects",
          meta: { title: "R2 objects", robots: "noindex" },
        }),
    }),
  };
}

/** The page's form action, behind the `SHOWCASE_BUCKET` check: writes the object, then redirects to the page. */
export function createR2ObjectWriteController() {
  return {
    middleware: createMiddleware(validateR2Binding("SHOWCASE_BUCKET")),
    handler: defineAction(showcaseRouteMap.r2ObjectsWrite, {
      schema: v.strictObject({}),
      handle: async (_data, c) => {
        const written = await writeShowcaseObject(c, { now: Date.now });
        if (!written.ok) throw new Error(`showcase R2 object cannot be written: ${written.error.message}`);
        return createRedirectResponse(showcaseRouteMap.r2Objects.href(), 303);
      },
    }),
  };
}

/** The download route, behind the `SHOWCASE_BUCKET` check then the link's signature, serving the object it names as an attachment. */
export function createR2ObjectDownloadController() {
  return {
    middleware: createMiddleware(validateR2Binding("SHOWCASE_BUCKET"), createSignedObjectGuard<AppEnv>({ ring: objectLinkRing })),
    handler: definePage(showcaseRouteMap.r2ObjectsDownload, {
      cache: "no-store",
      view: async (c) => {
        const served = await serveStoredObject(c, signedObjectKey.get(c));
        if (served.ok) return served.data;
        requestLog.get(c).error("Showcase R2 object could not be served", { error: serializeError(served.error) });
        return new Response("Service Unavailable", { status: 503 });
      },
    }),
  };
}
