import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

import { createPdfImage, createPdfRenderer, describePdfLayout } from "@y-core/forge/render/pdf";
import { auditPdf } from "@y-core/forge/render/pdf/audit";
import { createFakeAssetsFetcher } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { SHOWCASE_AGREEMENT } from "../../../src/showcase/model/agreement";
import { SHOWCASE_INVOICE, summarizeInvoice } from "../../../src/showcase/model/invoice";
import { SHOWCASE_REPORT } from "../../../src/showcase/model/report";
import { agreementPdf } from "../../../src/showcase/views/agreement-pdf";
import { invoicePdf } from "../../../src/showcase/views/invoice-pdf";
import { reportPdf } from "../../../src/showcase/views/report-pdf";
import { createTestEnv } from "../../env";
import { app } from "../app";
import { createMinimumEnv } from "../bindings";

const minimumEnv = createMinimumEnv();

const PDF_URL = "https://example.com/showcase/pdf";

const fetchPdf = () => app.request(PDF_URL, {}, minimumEnv);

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
    // warden-allow apps-code-review-substring-markup — XMP metadata inside a PDF's bytes, which no markup helper reads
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
      {
        rule: "tagged",
        message: "the document carries no structure tree, so a screen reader has only the drawing order to read; set tagged: true",
      },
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

const REPORT_URL = "https://example.com/showcase/pdf/report";

const markJson = JSON.stringify({
  width: 40,
  height: 40,
  paths: [{ commands: [{ op: "rect", x: 0, y: 0, width: 40, height: 40 }], fill: [0, 0, 0] }],
});

const chartBytes = new Uint8Array(readFileSync("src/showcase/assets/report-chart.png"));

const BUILT_ASSETS = { "/assets/marks/report-mark.json": markJson, "/assets/img/report-chart.png": chartBytes };

const reportEnv = createTestEnv({ ...minimumEnv, ASSETS: createFakeAssetsFetcher(BUILT_ASSETS) });

const fetchReport = (env: AppEnv = reportEnv) => app.request(REPORT_URL, {}, env);

const servedReport = async () => {
  const chart = await createPdfImage(chartBytes);
  if (!chart.ok) throw new Error(chart.error.message);
  return reportPdf(SHOWCASE_REPORT, { mark: JSON.parse(markJson), chart: chart.data });
};

const reportPages = async () => {
  const { document, options } = await servedReport();
  const described = describePdfLayout(document, options);
  if (!described.ok) throw new Error(described.error.message);
  return described.data.pages.map((page) => page.nodes.flatMap((node) => (node.kind === "text" ? [{ tag: node.tag, text: node.text }] : [])));
};

describe("GET /showcase/pdf/report", () => {
  it("serves the report inline as application/pdf under its own filename", async () => {
    const res = await fetchReport();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe("inline; filename=render-report.pdf");
  });

  it("serves exactly the bytes a fresh render of the audited report produces", async () => {
    const { document, options } = await servedReport();
    const fresh = await createPdfRenderer(options).render(document);
    if (!fresh.ok) throw new Error(fresh.error.message);
    expect(await bytesOf(await fetchReport())).toEqual(fresh.data);
  });

  it("carries the report title and its pdfuaid part in the uncompressed XMP packet", async () => {
    const body = latin1(await bytesOf(await fetchReport()));
    // warden-allow apps-code-review-substring-markup — XMP metadata inside a PDF's bytes, which no markup helper reads
    expect(body).toContain('<rdf:li xml:lang="x-default">Render report</rdf:li>');
    // warden-allow apps-code-review-substring-markup — XMP metadata inside a PDF's bytes, which no markup helper reads
    expect(body).toContain("<pdfuaid:part>1</pdfuaid:part>");
  });

  it("answers the HTML error page rather than a PDF when the asset build's mark is missing", async () => {
    const res = await fetchReport(minimumEnv);
    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
  });

  it("answers the HTML error page rather than a PDF when the asset build's mark is not artwork", async () => {
    const notArtwork = { ...BUILT_ASSETS, "/assets/marks/report-mark.json": JSON.stringify({ width: 40 }) };
    const env = { ...minimumEnv, ASSETS: createFakeAssetsFetcher(notArtwork) };
    const res = await fetchReport(createTestEnv(env));
    expect([res.status, res.headers.get("content-type")]).toEqual([500, "text/html; charset=utf-8"]);
  });
});

describe("the served report document", () => {
  it("audits to the one finding a tagged base-14 render carries: no embedded face", async () => {
    const { document, options } = await servedReport();
    expect(auditPdf(document, options)).toEqual([
      { rule: "fonts", message: "a tagged document set in the base-14 faces relies on a font the file does not carry; embed one" },
    ]);
  });

  it("runs onto two pages, each opening on the letterhead and the running header", async () => {
    const pages = await reportPages();
    expect(pages).toHaveLength(2);
    for (const page of pages) {
      expect(page.slice(0, 5).map(({ text }) => text)).toEqual([
        "Forge Studio",
        "Rendered on the server by @y-core/forge",
        "reports@forge.example",
        "+27 21 555 0100",
        "Forge Studio · Render report",
      ]);
    }
  });

  it("closes every page on a footer numbering it against the page count", async () => {
    const footers = (await reportPages()).map((page) => page.slice(-5).map(({ text }) => text));
    expect(footers).toEqual([
      ["https://forge.example/docs/render/pdf", "Page", "1", "of", "2"],
      ["https://forge.example/docs/render/pdf", "Page", "2", "of", "2"],
    ]);
  });

  it("sets the outline's heads and sub-heads in order, each on the page it lands on", async () => {
    const heads = (await reportPages()).flatMap((page, index) =>
      page.flatMap(({ tag, text }) => (tag === "heading" || tag === "subheading" ? [[index + 1, tag, text]] : [])),
    );
    expect(heads).toEqual([
      [1, "heading", "SUMMARY"],
      [1, "heading", "THROUGHPUT"],
      [1, "subheading", "By renderer"],
      [1, "subheading", "By page count"],
      [2, "heading", "METHOD"],
      [2, "subheading", "Sampling"],
      [2, "subheading", "Tagging"],
      [2, "heading", "APPENDIX"],
    ]);
  });

  it("announces the mark, the chart and the trend line by their alt, and links its source", async () => {
    const { document, options } = await servedReport();
    const described = describePdfLayout(document, options);
    if (!described.ok) throw new Error(described.error.message);
    const [first] = described.data.pages;
    expect([...new Set(first?.nodes.flatMap((node) => (node.alt === undefined ? [] : [`${node.kind}:${node.alt}`])))]).toEqual([
      "path:The Forge Studio mark",
      "image:A bar chart of render time by renderer",
      "path:A line rising from 18 to 46 over six samples",
    ]);
    expect(first?.nodes.flatMap((node) => (node.kind === "text" && node.tag === "link" ? [node.text] : []))).toEqual([
      "Read the PDF renderer's documentation",
    ]);
  });
});

const fetchAgreement = () => app.request("https://example.com/showcase/pdf/agreement", {}, minimumEnv);

describe("GET /showcase/pdf/agreement", () => {
  it("serves the agreement inline as application/pdf under its referenced filename", async () => {
    const res = await fetchAgreement();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe("inline; filename=agreement-FS-AGR-0007.pdf");
  });

  it("serves exactly the bytes a fresh render of the audited agreement produces", async () => {
    const { document, options } = agreementPdf(SHOWCASE_AGREEMENT);
    const fresh = await createPdfRenderer(options).render(document);
    if (!fresh.ok) throw new Error(fresh.error.message);
    expect(await bytesOf(await fetchAgreement())).toEqual(fresh.data);
  });

  it("audits to the one finding a tagged base-14 render carries: no embedded face", () => {
    const { document, options } = agreementPdf(SHOWCASE_AGREEMENT);
    expect(auditPdf(document, options)).toEqual([
      { rule: "fonts", message: "a tagged document set in the base-14 faces relies on a font the file does not carry; embed one" },
    ]);
  });
});
