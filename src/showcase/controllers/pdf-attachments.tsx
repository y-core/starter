/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { ContentDisposition, createPdfResponse } from "@y-core/forge/http";
import { createPdfRenderer } from "@y-core/forge/render/pdf";

import { definePage } from "../../app/handlers";
import { invoiceAttachment, readAttachedInvoice, SHOWCASE_INVOICE, summarizeInvoice } from "../model/invoice";
import { showcaseRouteMap } from "../routes";
import { AttachmentsDemo } from "../views/attachments-demo";
import { attachedInvoicePdf } from "../views/invoice-pdf";

function createAttachedInvoiceRender(): () => Promise<Uint8Array<ArrayBuffer>> {
  const { document, options } = attachedInvoicePdf(summarizeInvoice(SHOWCASE_INVOICE), invoiceAttachment(SHOWCASE_INVOICE));
  const renderer = createPdfRenderer(options);
  return async () => {
    const rendered = await renderer.render(document);
    if (!rendered.ok) throw new Error(`showcase attached invoice cannot render: ${rendered.error.message}`);
    return rendered.data;
  };
}

/** Serves the showcase invoice as a download carrying its JSON data as an attached file. */
export function createAttachedInvoicePdfController() {
  const render = createAttachedInvoiceRender();
  const disposition = new ContentDisposition({ type: "attachment", filename: `invoice-${SHOWCASE_INVOICE.number}-with-data.pdf` }).toString();
  return definePage(showcaseRouteMap.pdfAttachmentsDownload, {
    view: async () => createPdfResponse(await render(), 200, { "content-disposition": disposition }),
  });
}

/** The attachments page, reading the invoice back out of a fresh render of the PDF that carries it. */
export function createAttachmentsController() {
  const render = createAttachedInvoiceRender();
  return definePage(showcaseRouteMap.pdfAttachments, {
    loader: async () => {
      const read = await readAttachedInvoice(await render());
      if (!read.ok) throw new Error(`showcase attached invoice cannot be read back: ${read.error.message}`);
      return read.data;
    },
    view: (c, _config, state) =>
      renderShell(c, <AttachmentsDemo data={state.data} />, {
        mount: "showcase",
        page: "pdf-attachments",
        meta: { title: "PDF attachments", robots: "noindex" },
      }),
  });
}
