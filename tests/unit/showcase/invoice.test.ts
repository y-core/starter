import { describe, expect, it } from "bun:test";

import { SHOWCASE_INVOICE, summarizeInvoice } from "../../../src/showcase/model/invoice";
import type { Invoice } from "../../../src/showcase/model/types";

const ISSUER = {
  name: "Forge Studio",
  tagline: "Rendered on the server by @y-core/forge",
  email: "accounts@forge.example",
  phone: "+27 21 555 0100",
};

describe("summarizeInvoice", () => {
  it("prices the showcase invoice's lines and totals them as the spec states", () => {
    expect(summarizeInvoice(SHOWCASE_INVOICE)).toEqual({
      number: "FS-2026-0042",
      issuedOn: "2026-10-21",
      billedTo: "Ada Lovelace",
      issuer: ISSUER,
      lines: [
        { description: "Design review", quantity: 2, unitCents: 450_00, amountCents: 2 * 450_00 },
        { description: "Accessibility audit", quantity: 1, unitCents: 1_250_00, amountCents: 1 * 1_250_00 },
        { description: "Print stylesheet", quantity: 3, unitCents: 75_50, amountCents: 3 * 75_50 },
      ],
      totalCents: 2_376_50,
    });
  });

  it("totals an invoice with no lines to zero cents", () => {
    const empty: Invoice = { number: "X-0", issuedOn: "2026-01-01", billedTo: "Nobody", issuer: ISSUER, lines: [] };
    expect(summarizeInvoice(empty)).toEqual({ ...empty, lines: [], totalCents: 0 });
  });

  it("leaves the invoice it was given unchanged", () => {
    const before = structuredClone(SHOWCASE_INVOICE);
    summarizeInvoice(SHOWCASE_INVOICE);
    expect(SHOWCASE_INVOICE).toEqual(before);
  });
});
