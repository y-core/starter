import { Field, Heading, Note, QrCode, Table, Text } from "@y-core/forge/render/pdf";
import type { PdfAttachment } from "@y-core/forge/render/pdf";

import { formatEuro } from "../model/invoice";
import type { InvoiceSummary } from "../model/types";
import type { InvoicePdf } from "./types";

export function invoicePdf(summary: InvoiceSummary): InvoicePdf {
  const title = `Invoice ${summary.number}`;
  const total = formatEuro(summary.totalCents);
  return {
    document: {
      title,
      letterhead: summary.issuer,
      content: [
        Field({
          fields: [
            { label: "Billed to", value: summary.billedTo, span: 6 },
            { label: "Issued", value: summary.issuedOn, span: 6 },
          ],
        }),
        Heading({ children: "Line items" }),
        Table({
          tracks: [3, 1, 1, 1],
          header: ["Item", "Qty", "Unit price", "Amount"].map((column) => Text({ children: column })),
          rows: summary.lines.map((line) => [
            Text({ children: line.description }),
            Text({ children: String(line.quantity) }),
            Text({ children: formatEuro(line.unitCents) }),
            Text({ children: formatEuro(line.amountCents) }),
          ]),
        }),
        Field({ fields: [{ label: "Total due", value: total }] }),
        QrCode({ value: `${title}, total due ${total}`, size: 96, alt: `QR code for invoice ${summary.number}` }),
        Note({ children: "Payable within 30 days of issue — thank you." }),
      ],
    },
    options: { metadata: "standard", info: { title }, lang: "en-GB", maxPages: 1 },
  };
}

export function attachedInvoicePdf(summary: InvoiceSummary, data: PdfAttachment): InvoicePdf {
  const { document, options } = invoicePdf(summary);
  return { document, options: { ...options, attachments: [data] } };
}
