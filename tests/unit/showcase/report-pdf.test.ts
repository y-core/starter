import { describe, expect, it } from "bun:test";

import { describePdfLayout } from "@y-core/forge/render/pdf";
import type { PdfImage } from "@y-core/forge/render/pdf";

import { SHOWCASE_REPORT } from "../../../src/showcase/model/report";
import type { Report } from "../../../src/showcase/model/types";
import { reportPdf } from "../../../src/showcase/views/report-pdf";

const CHART: PdfImage = { width: 2, height: 1, bytes: new Uint8Array(6), bitsPerComponent: 8, colourSpace: "/DeviceRGB", filter: "FlateDecode" };

const ARTWORK = {
  mark: { width: 10, height: 10, paths: [{ commands: [{ op: "rect" as const, x: 0, y: 0, width: 10, height: 10 }], fill: [0, 0, 0] as const }] },
  chart: CHART,
};

const report = (overrides: Partial<Report> = {}): Report => ({ ...SHOWCASE_REPORT, ...overrides });

describe("reportPdf", () => {
  it("writes the title, author, subject and keywords into the info metadata, the title matching the document's", () => {
    const { document, options } = reportPdf(report(), ARTWORK);
    expect(document.title).toBe("Render report");
    expect(options.info).toEqual({
      title: "Render report",
      author: "Forge Studio",
      subject: "How the showcase renders a tagged, multi-page PDF on the server",
      keywords: "pdf, render, tagged, showcase",
    });
  });

  it("renders tagged under standard metadata in British English, within four pages", () => {
    const { options } = reportPdf(report(), ARTWORK);
    expect([options.tagged, options.metadata, options.lang, options.maxPages]).toEqual([true, "standard", "en-GB", 4]);
  });

  it("names the issuer in the mark's alt, so the letterhead's drawing is announced", () => {
    expect(reportPdf(report(), ARTWORK).document.letterhead?.mark?.alt).toBe("The Forge Studio mark");
  });

  it("paints headings, rules and the letterhead from the palette the report names", () => {
    const { palette } = reportPdf(report(), ARTWORK).options;
    expect([palette?.ink("heading"), palette?.ink("rule"), palette?.ink("intro")]).toEqual([
      [0x2a / 255, 0x55 / 255, 0x55 / 255],
      [0x99 / 255, 0xcc / 255, 0xcc / 255],
      undefined,
    ]);
  });

  it("refuses an ink written in a notation the palette does not read", () => {
    expect(() => reportPdf(report({ inks: { heading: "teal" } }), ARTWORK)).toThrow(
      "showcase report palette: heading: expected #rrggbb or #rrggbbaa, got teal",
    );
  });

  it("numbers a one-page report as page 1 of 1", () => {
    const { document, options } = reportPdf(
      report({ sections: [{ heading: "Only", paragraphs: ["One line."], subsections: [] }], figures: [] }),
      ARTWORK,
    );
    const described = describePdfLayout(document, options);
    if (!described.ok) throw new Error(described.error.message);
    expect(described.data.pages.map((page) => page.nodes.flatMap((node) => (node.kind === "text" ? [node.text] : [])).slice(-3))).toEqual([
      ["1", "of", "1"],
    ]);
  });
});
