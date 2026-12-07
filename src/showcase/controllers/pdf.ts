import { ContentDisposition, createPdfResponse } from "@y-core/forge/http";
import { createPdfRenderer } from "@y-core/forge/render/pdf";

import { definePage } from "../../app/handlers";
import { SHOWCASE_AGREEMENT } from "../model/agreement";
import { SHOWCASE_INVOICE, summarizeInvoice } from "../model/invoice";
import { SHOWCASE_REPORT } from "../model/report";
import { showcaseRouteMap } from "../routes";
import { loadReportArtwork } from "../services/report-artwork";
import { agreementPdf } from "../views/agreement-pdf";
import { invoicePdf } from "../views/invoice-pdf";
import { reportPdf } from "../views/report-pdf";

/** Serves the showcase invoice inline as a PDF rendered in the base-14 faces. */
export function createInvoicePdfController() {
  const { document, options } = invoicePdf(summarizeInvoice(SHOWCASE_INVOICE));
  const renderer = createPdfRenderer(options);
  const disposition = new ContentDisposition({ type: "inline", filename: `invoice-${SHOWCASE_INVOICE.number}.pdf` }).toString();
  return definePage(showcaseRouteMap.pdf, {
    view: async () => {
      const rendered = await renderer.render(document);
      if (!rendered.ok) throw new Error(`showcase invoice cannot render: ${rendered.error.message}`);
      return createPdfResponse(rendered.data, 200, { "content-disposition": disposition });
    },
  });
}

/** Serves the showcase report inline as a tagged multi-page PDF, drawing the artwork the asset build wrote. */
export function createReportPdfController() {
  const disposition = new ContentDisposition({ type: "inline", filename: "render-report.pdf" }).toString();
  return definePage(showcaseRouteMap.pdfReport, {
    view: async (c) => {
      const artwork = await loadReportArtwork(c);
      if (!artwork.ok) throw new Error(`showcase report cannot load its artwork: ${artwork.error.message}`);
      const { document, options } = reportPdf(SHOWCASE_REPORT, artwork.data);
      const rendered = await createPdfRenderer(options).render(document);
      if (!rendered.ok) throw new Error(`showcase report cannot render: ${rendered.error.message}`);
      return createPdfResponse(rendered.data, 200, { "content-disposition": disposition });
    },
  });
}

/** Serves the showcase agreement inline as a tagged PDF authored through the PDF JSX runtime. */
export function createAgreementPdfController() {
  const { document, options } = agreementPdf(SHOWCASE_AGREEMENT);
  const renderer = createPdfRenderer(options);
  const disposition = new ContentDisposition({ type: "inline", filename: `agreement-${SHOWCASE_AGREEMENT.reference}.pdf` }).toString();
  return definePage(showcaseRouteMap.pdfAgreement, {
    view: async () => {
      const rendered = await renderer.render(document);
      if (!rendered.ok) throw new Error(`showcase agreement cannot render: ${rendered.error.message}`);
      return createPdfResponse(rendered.data, 200, { "content-disposition": disposition });
    },
  });
}
