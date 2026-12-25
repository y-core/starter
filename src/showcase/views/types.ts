import type { PdfDocument, PdfRendererOptions } from "@y-core/forge/render/pdf";

export type ShowcasePage = "index" | "interactive" | "runtime" | "htmx" | "turnstile" | "chrome";

export interface CatalogAlternative {
  when: string;
  id: string;
}

export interface InvoicePdf {
  document: PdfDocument;
  options: PdfRendererOptions;
}

export interface ReportPdf {
  document: PdfDocument;
  options: PdfRendererOptions;
}

export interface AgreementPdf {
  document: PdfDocument;
  options: PdfRendererOptions;
}
