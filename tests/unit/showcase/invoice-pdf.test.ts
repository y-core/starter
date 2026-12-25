import { describe, expect, it } from "bun:test";

import { createPdfRenderer, describePdfLayout, QrCode } from "@y-core/forge/render/pdf";

import { SHOWCASE_INVOICE, summarizeInvoice } from "../../../src/showcase/model/invoice";
import type { InvoiceSummary } from "../../../src/showcase/model/types";
import { invoicePdf } from "../../../src/showcase/views/invoice-pdf";

const summary = (lines: InvoiceSummary["lines"], totalCents: number): InvoiceSummary => ({
  number: "X-1",
  issuedOn: "2026-01-01",
  billedTo: "Grace Hopper",
  issuer: { name: "Issuer", tagline: "Tagline", email: "a@b.example", phone: "+1 555 0100" },
  lines,
  totalCents,
});

const pagesOf = (pdf: ReturnType<typeof invoicePdf>) => {
  const described = describePdfLayout(pdf.document, pdf.options);
  if (!described.ok) throw new Error(described.error.message);
  return described.data.pages;
};

const textsOf = (pdf: ReturnType<typeof invoicePdf>) =>
  pagesOf(pdf).flatMap((page) => page.nodes.flatMap((node) => (node.kind === "text" ? [node.text] : [])));

describe("invoicePdf", () => {
  it("sets a line's unit price and amount, and the total, in euros with thousands separators and two-digit cents", () => {
    const texts = textsOf(invoicePdf(summary([{ description: "Widget", quantity: 1, unitCents: 5, amountCents: 100_000 }], 123_456_789)));
    expect(texts.slice(texts.indexOf("Widget"), texts.indexOf("Widget") + 4)).toEqual(["Widget", "1", "€0.05", "€1,000.00"]);
    expect(texts.slice(texts.indexOf("Total due"), texts.indexOf("Total due") + 2)).toEqual(["Total due", "€1,234,567.89"]);
  });

  it("draws one QR code announced by the invoice number, keeping the showcase invoice on one page", () => {
    const pages = pagesOf(invoicePdf(summarizeInvoice(SHOWCASE_INVOICE)));
    expect(pages.length).toBe(1);
    const alts = pages.flatMap((page) => page.nodes.flatMap((node) => (node.kind === "path" && node.alt !== undefined ? [node.alt] : [])));
    expect(alts).toEqual(["QR code for invoice FS-2026-0042"]);
  });

  it("encodes the invoice number and the formatted total in the QR code", async () => {
    const { document, options } = invoicePdf(summarizeInvoice(SHOWCASE_INVOICE));
    if (!Array.isArray(document.content)) throw new Error("the invoice's content is not a list");
    const code = QrCode({ value: "Invoice FS-2026-0042, total due €2,376.50", size: 96, alt: "QR code for invoice FS-2026-0042" });
    const renderer = createPdfRenderer(options);
    const drawn = await renderer.render(document);
    const expected = await renderer.render({ ...document, content: document.content.with(-2, code) });
    if (!drawn.ok || !expected.ok) throw new Error("an invoice did not render");
    expect(drawn.data).toEqual(expected.data);
  });

  it("names the document and its metadata title from the invoice number alike", () => {
    const { document, options } = invoicePdf(summary([], 0));
    expect(document.title).toBe("Invoice X-1");
    expect(options.info?.title).toBe("Invoice X-1");
  });

  it("renders under standard metadata in British English and refuses a second page", () => {
    const { options } = invoicePdf(summary([], 0));
    expect(options.metadata).toBe("standard");
    expect(options.lang).toBe("en-GB");
    expect(options.maxPages).toBe(1);
  });

  it("refuses a line the base-14 faces cannot set on the encoding error kind", async () => {
    const { document, options } = invoicePdf(summary([{ description: "価", quantity: 1, unitCents: 1, amountCents: 1 }], 1));
    const rendered = await createPdfRenderer(options).render(document);
    expect(rendered.ok ? "rendered" : rendered.error.kind).toBe("encoding");
  });
});
