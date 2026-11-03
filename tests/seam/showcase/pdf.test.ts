import { describe, expect, it } from "bun:test";

import { createPdfRenderer, describePdfLayout } from "@y-core/forge/render/pdf";
import { auditPdf } from "@y-core/forge/render/pdf/audit";
import { fakeD1, fakeKV } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { SHOWCASE_INVOICE, summarizeInvoice } from "../../../src/showcase/model/invoice";
import { invoicePdf } from "../../../src/showcase/views/invoice-pdf";
import { app } from "../../../src/worker";
import { CONFIG_ENV } from "../../env";

const MINIMUM_ENV = {
  ASSETS: { fetch: async () => new Response("", { status: 200 }) },
  SITE_ORIGIN: "https://example.com",
  ...CONFIG_ENV,
  AUTH_KV: fakeKV(),
  DB: fakeD1(),
} as unknown as AppEnv;

const PDF_URL = "https://example.com/showcase/pdf";

const fetchPdf = () => app.request(PDF_URL, {}, MINIMUM_ENV);

const bytesOf = async (res: Response) => new Uint8Array(await res.arrayBuffer());

const latin1 = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

const served = () => invoicePdf(summarizeInvoice(SHOWCASE_INVOICE));

const textDrawings = () => {
  const { document, options } = served();
  const described = describePdfLayout(document, options);
  if (!described.ok) throw new Error(described.error.message);
  return described.data.pages.flatMap((page, index) =>
    page.nodes.flatMap((node) => (node.kind === "text" ? [{ page: index + 1, x: node.x, y: node.y, text: node.text }] : [])),
  );
};

describe("GET /showcase/pdf", () => {
  it("serves the invoice inline as application/pdf under its numbered filename", async () => {
    const res = await fetchPdf();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe("inline; filename=invoice-FS-2026-0042.pdf");
  });

  it("sends nosniff so a browser keeps to the declared type", async () => {
    expect((await fetchPdf()).headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("is a compressed PDF 1.5 file from header to end-of-file marker", async () => {
    const body = latin1(await bytesOf(await fetchPdf()));
    expect(body.startsWith("%PDF-1.5\n")).toBe(true);
    expect(body.endsWith("%%EOF\n")).toBe(true);
  });

  it("carries the invoice title in its uncompressed XMP packet", async () => {
    expect(latin1(await bytesOf(await fetchPdf()))).toContain('<rdf:li xml:lang="x-default">Invoice FS-2026-0042</rdf:li>');
  });

  it("serves exactly the bytes a fresh render of the audited document produces", async () => {
    const { document, options } = served();
    const fresh = await createPdfRenderer(options).render(document);
    if (!fresh.ok) throw new Error(fresh.error.message);
    expect(await bytesOf(await fetchPdf())).toEqual(fresh.data);
  });
});

describe("the served invoice document", () => {
  it("audits to the one untagged finding a base-14 render carries", () => {
    const { document, options } = served();
    expect(auditPdf(document, options)).toEqual([
      { rule: "tagged", message: "the document carries no structure tree, so a screen reader has only the drawing order to read" },
    ]);
  });

  it("sets the letterhead, title, fields, line items, total and note on page one in reading order", () => {
    expect(textDrawings().map(({ page, text }) => [page, text])).toEqual([
      [1, "Forge Studio"],
      [1, "Rendered on the server by @y-core/forge"],
      [1, "accounts@forge.example"],
      [1, "+27 21 555 0100"],
      [1, "INVOICE FS-2026-0042"],
      [1, "Billed to"],
      [1, "Ada Lovelace"],
      [1, "Issued"],
      [1, "2026-10-21"],
      [1, "LINE ITEMS"],
      [1, "Item"],
      [1, "Qty"],
      [1, "Unit price"],
      [1, "Amount"],
      [1, "Design review"],
      [1, "2"],
      [1, "€450.00"],
      [1, "€900.00"],
      [1, "Accessibility audit"],
      [1, "1"],
      [1, "€1,250.00"],
      [1, "€1,250.00"],
      [1, "Print stylesheet"],
      [1, "3"],
      [1, "€75.50"],
      [1, "€226.50"],
      [1, "Total due"],
      [1, "€2,376.50"],
      [1, "Payable within 30 days of issue — thank you."],
    ]);
  });

  it("starts no two runs of text at the same point on a page", () => {
    const origins = textDrawings().map(({ page, x, y }) => `${page}:${x}:${y}`);
    expect(origins.filter((origin, index) => origins.indexOf(origin) !== index)).toEqual([]);
  });
});
