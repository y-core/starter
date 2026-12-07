import { describe, expect, it } from "bun:test";

import { createPdfRenderer } from "@y-core/forge/render/pdf";
import { readPdfAttachments } from "@y-core/forge/render/pdf/attachments";
import { readAttributes, findElement, findElements, readInnerMarkup } from "@y-core/forge/testing";

import { invoiceAttachment, readAttachedInvoice, SHOWCASE_INVOICE, summarizeInvoice } from "../../../src/showcase/model/invoice";
import { attachedInvoicePdf } from "../../../src/showcase/views/invoice-pdf";
import { app } from "../app";
import { createMinimumEnv } from "../bindings";

const MINIMUM_ENV = createMinimumEnv();

/** Each `<dt>`'s inner markup beside the `<dd>` at the same position — an unpaired one shows as `undefined`. */
const termsOf = (html: string) => {
  const terms = findElements(html, "dt").map(readInnerMarkup);
  const values = findElements(html, "dd").map(readInnerMarkup);
  return Array.from({ length: Math.max(terms.length, values.length) }, (_, at) => [terms[at], values[at]] as const);
};

const cellsOf = (html: string) => findElements(html, "tr").map((row) => findElements(row, "td").map(readInnerMarkup));

const DOWNLOAD_URL = "https://example.com/showcase/pdf/attachments/download";
const PAGE_URL = "https://example.com/showcase/pdf/attachments";

const fetchDownload = () => app.request(DOWNLOAD_URL, {}, MINIMUM_ENV);

const bytesOf = async (res: Response) => new Uint8Array(await res.arrayBuffer());

const ATTACHED_JSON = new TextEncoder().encode(JSON.stringify(SHOWCASE_INVOICE));

async function renderWith(data: ReturnType<typeof invoiceAttachment>) {
  const { document, options } = attachedInvoicePdf(summarizeInvoice(SHOWCASE_INVOICE), data);
  const rendered = await createPdfRenderer(options).render(document);
  if (!rendered.ok) throw new Error(rendered.error.message);
  return rendered.data;
}

describe("GET /showcase/pdf/attachments/download", () => {
  it("serves the invoice as a downloaded application/pdf under its own filename", async () => {
    const res = await fetchDownload();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe("attachment; filename=invoice-FS-2026-0042-with-data.pdf");
  });

  it("carries the invoice JSON as its one Data attachment, byte for byte", async () => {
    const read = await readPdfAttachments(await bytesOf(await fetchDownload()));
    if (!read.ok) throw read.error;
    expect(read.data.map(({ name, mime, relationship, description, modified }) => ({ name, mime, relationship, description, modified }))).toEqual([
      {
        name: "invoice-FS-2026-0042.json",
        mime: "application/json",
        relationship: "Data",
        description: "The invoice as structured data",
        modified: new Date("2026-10-21T00:00:00Z"),
      },
    ]);
    expect(read.data[0]?.bytes).toEqual(ATTACHED_JSON);
  });
});

describe("readAttachedInvoice", () => {
  it("reads back the invoice the download carries, priced again from its lines", async () => {
    const read = await readAttachedInvoice(await bytesOf(await fetchDownload()));
    if (!read.ok) throw read.error;
    expect(read.data).toEqual({
      file: {
        name: "invoice-FS-2026-0042.json",
        mime: "application/json",
        relationship: "Data",
        modified: new Date("2026-10-21T00:00:00Z"),
        size: ATTACHED_JSON.length,
      },
      invoice: summarizeInvoice(SHOWCASE_INVOICE),
    });
  });

  it("fails on the plain invoice, which attaches nothing, rather than answering empty data", async () => {
    const plain = await bytesOf(await app.request("https://example.com/showcase/pdf", {}, MINIMUM_ENV));
    const failure = { ok: false, error: new Error("the catalog carries no /EmbeddedFiles name tree") };
    expect(await readPdfAttachments(plain)).toEqual(failure);
    expect(await readAttachedInvoice(plain)).toEqual(failure);
  });

  it("fails on attached JSON that is not shaped as an invoice", async () => {
    const pdf = await renderWith({ ...invoiceAttachment(SHOWCASE_INVOICE), bytes: new TextEncoder().encode('{"number":42}') });
    expect(await readAttachedInvoice(pdf)).toEqual({ ok: false, error: new Error("the attached data is not an invoice at number") });
  });

  it("fails on an attachment that is not JSON data", async () => {
    const pdf = await renderWith({ ...invoiceAttachment(SHOWCASE_INVOICE), mime: "text/plain" });
    expect(await readAttachedInvoice(pdf)).toEqual({ ok: false, error: new Error("the PDF carries no JSON data attachment") });
  });
});

describe("GET /showcase/pdf/attachments", () => {
  it("renders the file it read back and the invoice values its JSON carries", async () => {
    const res = await app.request(PAGE_URL, {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    const main = findElement(await res.text(), "main");
    expect(termsOf(findElement(main, "section", 'id="attached-file"'))).toEqual([
      ["Name", "invoice-FS-2026-0042.json"],
      ["Type", "application/json"],
      ["Relationship", "Data"],
      ["Modified", "2026-10-21T00:00:00.000Z"],
      ["Size", `${ATTACHED_JSON.length} bytes`],
    ]);
    expect(termsOf(findElement(main, "section", 'id="attached-invoice"'))).toEqual([
      ["Invoice", "FS-2026-0042"],
      ["Billed to", "Ada Lovelace"],
      ["Issued", "2026-10-21"],
      ["Total due", "€2,376.50"],
    ]);
    expect(cellsOf(findElement(main, "tbody"))).toEqual([
      ["Design review", "2", "€450.00", "€900.00"],
      ["Accessibility audit", "1", "€1,250.00", "€1,250.00"],
      ["Print stylesheet", "3", "€75.50", "€226.50"],
    ]);
  });

  it("links the download it read the data from", async () => {
    const link = findElement(await (await app.request(PAGE_URL, {}, MINIMUM_ENV)).text(), "a", 'href="/showcase/pdf/attachments/download"');
    expect([readAttributes(link), readInnerMarkup(link)]).toEqual([
      { "data-slot": "link", "data-tone": "primary", "data-decoration": "underline", href: "/showcase/pdf/attachments/download" },
      "Download the invoice with its data attached",
    ]);
  });
});
