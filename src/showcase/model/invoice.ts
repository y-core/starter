import type { PdfAttachment } from "@y-core/forge/render/pdf";
import { readPdfAttachments } from "@y-core/forge/render/pdf/attachments";
import { err, ok, captureResult } from "@y-core/forge/result";
import type { Result } from "@y-core/forge/result";
import { describeValidationIssue, v } from "@y-core/forge/validation";

import type { AttachedInvoice, Invoice, InvoiceSummary } from "./types";

const InvoiceSchema = v.strictObject({
  number: v.string(),
  issuedOn: v.pipe(v.string(), v.isoDate()),
  billedTo: v.string(),
  issuer: v.strictObject({ name: v.string(), tagline: v.string(), email: v.string(), phone: v.string() }),
  lines: v.array(
    v.strictObject({
      description: v.string(),
      quantity: v.pipe(v.number(), v.integer(), v.minValue(1)),
      unitCents: v.pipe(v.number(), v.integer(), v.minValue(0)),
    }),
  ),
});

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

/** Formats whole cents as a euro amount with thousands separators. @public */
export function formatEuro(cents: number): string {
  const whole = Math.floor(cents / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `€${whole}.${(cents % 100).toString().padStart(2, "0")}`;
}

/** The invoice as the JSON data file its PDF carries, dated the day it was issued. @public */
export function invoiceAttachment(invoice: Invoice): PdfAttachment {
  return {
    name: `invoice-${invoice.number}.json`,
    mime: "application/json",
    bytes: new TextEncoder().encode(JSON.stringify(invoice)),
    relationship: "Data",
    description: "The invoice as structured data",
    modified: new Date(`${invoice.issuedOn}T00:00:00Z`),
  };
}

/** Reads the invoice back out of a PDF's JSON data attachment, failing on a PDF that carries none or data that is not an invoice. @public */
export async function readAttachedInvoice(pdf: Uint8Array): Promise<Result<AttachedInvoice>> {
  const read = await readPdfAttachments(pdf);
  if (!read.ok) return read;
  const file = read.data.find((candidate) => candidate.relationship === "Data" && candidate.mime === "application/json");
  if (file === undefined) return err(new Error("the PDF carries no JSON data attachment"));
  const json = captureResult((): unknown => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(file.bytes)));
  if (!json.ok) return json;
  const parsed = v.safeParse(InvoiceSchema, json.data);
  if (!parsed.success) return err(new Error(`the attached data is not an invoice at ${describeValidationIssue(parsed.issues[0])}`));
  const { name, mime, relationship, modified, bytes } = file;
  return ok({ file: { name, mime, relationship, modified, size: bytes.length }, invoice: summarizeInvoice(parsed.output) });
}
