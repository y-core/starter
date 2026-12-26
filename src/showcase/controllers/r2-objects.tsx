/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import type { AppContext } from "@y-core/forge/context";
import { issueCsrfToken } from "@y-core/forge/form";
import { createRedirectResponse } from "@y-core/forge/http";
import { requestLog, serializeError } from "@y-core/forge/logging";
import { createMiddleware } from "@y-core/forge/router";
import { signedObjectKey, createSignedObjectGuard, validateR2Binding } from "@y-core/forge/storage/r2";
import { v } from "@y-core/forge/validation";

import { defineAction, definePage } from "../../app/handlers";
import type { AppEnv } from "../../app/types";
import { objectLinkRing, resolveObjectLinkRing } from "../app/middleware";
import type { R2ObjectsPageData } from "../model/types";
import { showcaseRouteMap } from "../routes";
import { readObjectWithLink, serveStoredObject, writeShowcaseObject } from "../services/r2-objects";
import { R2ObjectsDemo } from "../views/r2-objects-demo";

function issueWriteToken(c: AppContext<AppEnv>): Promise<string> {
  return issueCsrfToken(c, showcaseRouteMap.r2ObjectsWrite.href());
}

function renderPage(c: AppContext<AppEnv>, data: R2ObjectsPageData) {
  return renderShell(
    c,
    <R2ObjectsDemo data={data} />,
    { mount: "showcase", page: "r2-objects", meta: { title: "R2 objects", robots: "noindex" } },
    { status: data.failed ? 503 : 200 },
  );
}

export function createR2ObjectsController() {
  return {
    middleware: createMiddleware(validateR2Binding("SHOWCASE_BUCKET")),
    handler: definePage(showcaseRouteMap.r2Objects, {
      cache: "no-store",
      loader: async (c, config): Promise<R2ObjectsPageData> => {
        const linkBase = new URL(showcaseRouteMap.r2ObjectsDownload.href(), config.site.url.origin).toString();
        const reading = await readObjectWithLink(c, { ring: await resolveObjectLinkRing(c), linkBase });
        const csrfToken = await issueWriteToken(c);
        if (reading.ok) return { csrfToken, failed: false, reading: reading.data };
        requestLog.get(c).error("Showcase R2 object read failed", { error: serializeError(reading.error) });
        return { csrfToken, failed: true };
      },
      view: (c, _config, state) => renderPage(c, state.data),
    }),
  };
}

export function createR2ObjectWriteController() {
  return {
    middleware: createMiddleware(validateR2Binding("SHOWCASE_BUCKET")),
    handler: defineAction(showcaseRouteMap.r2ObjectsWrite, {
      schema: v.strictObject({}),
      handle: async (_data, c) => {
        const written = await writeShowcaseObject(c, { now: Date.now });
        if (written.ok) return createRedirectResponse(showcaseRouteMap.r2Objects.href(), 303);
        requestLog.get(c).error("Showcase R2 object write failed", { error: serializeError(written.error) });
        return renderPage(c, { csrfToken: await issueWriteToken(c), failed: true });
      },
    }),
  };
}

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
