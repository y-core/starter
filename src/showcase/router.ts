import type { Forge } from "@y-core/forge/app";
import { createController } from "@y-core/forge/router";

import type { AppEnv, AppNavContribution } from "../app/types";
import { avatarController } from "./controllers/avatar";
import { createCatalogController, createFlashController } from "./controllers/catalog";
import { createContextController } from "./controllers/context";
import { createD1QueriesController, createD1QueriesWriteController } from "./controllers/d1-queries";
import {
  dependentController,
  dialogController,
  feedController,
  headersController,
  oobController,
  paginateController,
  previewController,
  searchController,
  toastController,
  validateController,
  validateFormController,
} from "./controllers/fragments";
import { kvCacheController } from "./controllers/kv-cache";
import { createMarkdownPreviewController, createMarkdownTasksController, markdownController } from "./controllers/markdown";
import { createAgreementPdfController, createInvoicePdfController, createReportPdfController } from "./controllers/pdf";
import { createAttachedInvoicePdfController, createAttachmentsController } from "./controllers/pdf-attachments";
import { createR2ObjectDownloadController, createR2ObjectsController, createR2ObjectWriteController } from "./controllers/r2-objects";
import { createSigningController } from "./controllers/signing";
import { themeController } from "./controllers/theme";
import { createTurnstileVerifyController } from "./controllers/turnstile-verify";
import { showcaseRouteMap } from "./routes";

/** Mounts the showcase slice on the app. */
export function registerShowcase(app: Forge<AppEnv>): void {
  // Named before `app.map`, whose parameter type would otherwise widen the context an action with its own middleware is checked against.
  const pages = createController(showcaseRouteMap, {
    actions: {
      index: createCatalogController("index"),
      interactive: createCatalogController("interactive"),
      runtime: createCatalogController("runtime"),
      htmx: createCatalogController("htmx"),
      turnstile: createCatalogController("turnstile"),
      chrome: createCatalogController("chrome"),
      theme: themeController,
      markdown: markdownController,
      pdf: createInvoicePdfController(),
      pdfReport: createReportPdfController(),
      pdfAgreement: createAgreementPdfController(),
      pdfAttachments: createAttachmentsController(),
      pdfAttachmentsDownload: createAttachedInvoicePdfController(),
      kvCache: kvCacheController,
      r2Objects: createR2ObjectsController(),
      r2ObjectsWrite: createR2ObjectWriteController(),
      r2ObjectsDownload: createR2ObjectDownloadController(),
      d1Queries: createD1QueriesController(),
      d1QueriesWrite: createD1QueriesWriteController(),
      signing: createSigningController(),
      context: createContextController(),
    },
  });
  app.map(showcaseRouteMap, pages);
  app.map(
    showcaseRouteMap.api,
    createController(showcaseRouteMap.api, {
      actions: {
        preview: previewController,
        validate: validateController,
        search: searchController,
        paginate: paginateController,
        dependent: dependentController,
        toast: toastController,
        feed: feedController,
        dialog: dialogController,
        oob: oobController,
        validateForm: validateFormController,
        headers: headersController,
        flash: createFlashController(),
        avatar: avatarController,
        turnstileVerify: createTurnstileVerifyController(),
        markdownPreview: createMarkdownPreviewController(),
        markdownTasks: createMarkdownTasksController(),
      },
    }),
  );
}

/** The showcase slice's menu on the primary navbar. */
export const showcaseNav: AppNavContribution<string> = {
  items: [
    {
      key: "showcase",
      label: "Forge Showcase",
      items: [
        {
          label: "UI",
          items: [
            { label: "Components", href: "showcase" },
            { label: "Interactive", href: "showcaseInteractive" },
            { label: "Runtime", href: "showcaseRuntime" },
            { label: "HTMX", href: "showcaseHtmx" },
            { label: "Chrome", href: "showcaseChrome" },
            { label: "Turnstile", href: "showcaseTurnstile" },
            { label: "Theme customizer", href: "showcaseTheme" },
          ],
        },
        {
          label: "Render",
          items: [
            { label: "Markdown", href: "showcaseMarkdown" },
            {
              label: "PDF",
              items: [
                { label: "Invoice", href: "showcasePdf" },
                { label: "Report", href: "showcasePdfReport" },
                { label: "Agreement", href: "showcasePdfAgreement" },
                { label: "Attachments", href: "showcasePdfAttachments" },
              ],
            },
          ],
        },
        {
          label: "Platform",
          items: [
            { label: "KV cache", href: "showcaseKvCache" },
            { label: "R2 objects", href: "showcaseR2Objects" },
            { label: "D1 queries", href: "showcaseD1Queries" },
            { label: "Signing and sealing", href: "showcaseSigning" },
            { label: "Context & logging", href: "showcaseContext" },
          ],
        },
      ],
    },
  ],
  hrefs: {
    showcase: showcaseRouteMap.index.href(),
    showcaseInteractive: showcaseRouteMap.interactive.href(),
    showcaseRuntime: showcaseRouteMap.runtime.href(),
    showcaseHtmx: showcaseRouteMap.htmx.href(),
    showcaseChrome: showcaseRouteMap.chrome.href(),
    showcaseTurnstile: showcaseRouteMap.turnstile.href(),
    showcaseTheme: showcaseRouteMap.theme.href(),
    showcaseMarkdown: showcaseRouteMap.markdown.href(),
    showcasePdf: showcaseRouteMap.pdf.href(),
    showcasePdfReport: showcaseRouteMap.pdfReport.href(),
    showcasePdfAgreement: showcaseRouteMap.pdfAgreement.href(),
    showcasePdfAttachments: showcaseRouteMap.pdfAttachments.href(),
    showcaseKvCache: showcaseRouteMap.kvCache.href(),
    showcaseR2Objects: showcaseRouteMap.r2Objects.href(),
    showcaseD1Queries: showcaseRouteMap.d1Queries.href(),
    showcaseSigning: showcaseRouteMap.signing.href(),
    showcaseContext: showcaseRouteMap.context.href(),
  },
};
