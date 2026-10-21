import type { Invoice, InvoiceSummary } from "./types";

/** The one invoice the showcase renders as a PDF. @public */
export const SHOWCASE_INVOICE: Invoice = {
  number: "FS-2026-0042",
  issuedOn: "2026-10-21",
  billedTo: "Ada Lovelace",
  issuer: { name: "Forge Studio", tagline: "Rendered on the server by @y-core/forge", email: "accounts@forge.example", phone: "+27 21 555 0100" },
  lines: [
    { description: "Design review", quantity: 2, unitCents: 45_000 },
    { description: "Accessibility audit", quantity: 1, unitCents: 125_000 },
    { description: "Print stylesheet", quantity: 3, unitCents: 7_550 },
  ],
};

/** Prices each line of an invoice and totals them, in whole cents. @public */
export function summarizeInvoice(invoice: Invoice): InvoiceSummary {
  const lines = invoice.lines.map((line) => ({ ...line, amountCents: line.quantity * line.unitCents }));
  return { ...invoice, lines, totalCents: lines.reduce((total, line) => total + line.amountCents, 0) };
}
