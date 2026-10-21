import { definePage } from "@y-core/forge/app";
import { ContentDisposition, pdfResponse } from "@y-core/forge/http";
import { createPdfRenderer } from "@y-core/forge/render/pdf";

import type { AppConfig, AppEnv } from "../../app/types";
import { SHOWCASE_INVOICE, summarizeInvoice } from "../model/invoice";
import { invoicePdf } from "../views/invoice-pdf";

/** Serves the showcase invoice inline as a PDF rendered in the base-14 faces. */
export function createInvoicePdfController() {
  const { document, options } = invoicePdf(summarizeInvoice(SHOWCASE_INVOICE));
  const renderer = createPdfRenderer(options);
  const disposition = new ContentDisposition({ type: "inline", filename: `invoice-${SHOWCASE_INVOICE.number}.pdf` }).toString();
  return definePage<AppEnv, AppConfig>({
    view: async () => {
      const rendered = await renderer.render(document);
      if (!rendered.ok) throw new Error(`showcase invoice cannot render: ${rendered.error.message}`);
      return pdfResponse(rendered.data, 200, { "content-disposition": disposition });
    },
  });
}
