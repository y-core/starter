import { Field, Heading, Note, Table, Text } from "@y-core/forge/render/pdf";

import type { InvoiceSummary } from "../model/types";
import type { InvoicePdf } from "./types";

function formatEuro(cents: number): string {
  const whole = Math.floor(cents / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `€${whole}.${(cents % 100).toString().padStart(2, "0")}`;
}

/** The showcase invoice as a PDF document, with the base-14 options it is rendered and audited under. @public */
export function invoicePdf(summary: InvoiceSummary): InvoicePdf {
  const title = `Invoice ${summary.number}`;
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
        Field({ fields: [{ label: "Total due", value: formatEuro(summary.totalCents) }] }),
        Note({ children: "Payable within 30 days of issue — thank you." }),
      ],
    },
    options: { metadata: "standard", info: { title }, lang: "en-GB", maxPages: 1 },
  };
}
