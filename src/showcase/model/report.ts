import type { Report } from "./types";

/** Where the asset build writes the report's letterhead mark and its chart, under the public asset prefix. @public */
export const REPORT_ASSETS = { mark: "marks/report-mark.json", chart: "img/report-chart.png" } as const;

/** The one multi-page report the showcase renders as a tagged PDF. @public */
export const SHOWCASE_REPORT: Report = {
  title: "Render report",
  subject: "How the showcase renders a tagged, multi-page PDF on the server",
  keywords: "pdf, render, tagged, showcase",
  issuer: { name: "Forge Studio", tagline: "Rendered on the server by @y-core/forge", email: "reports@forge.example", phone: "+27 21 555 0100" },
  inks: { heading: "#2a5555", rule: "#99cccc", letterhead: "#2a5555" },
  source: { label: "Read the PDF renderer's documentation", uri: "https://forge.example/docs/render/pdf" },
  callout: "Every page of this report was laid out and written inside a Worker, with no browser and no font file.",
  figures: [
    { renderer: "Invoice", median: "4 ms", pages: "1" },
    { renderer: "Report", median: "9 ms", pages: "2" },
    { renderer: "Declaration", median: "12 ms", pages: "4" },
  ],
  sections: [
    {
      heading: "Summary",
      paragraphs: [
        "This report exercises the parts of the PDF renderer an invoice leaves alone: a running header and footer, a nested outline, links, drawn paths, a panel, an image and a letterhead mark converted from an SVG at build time.",
        "It is set in the base-14 faces, which every PDF viewer carries, so the file embeds no font and stays small.",
      ],
      subsections: [],
    },
    {
      heading: "Throughput",
      paragraphs: ["The chart below is a PNG bundled with the static assets; the line beside it is drawn with a pen, one segment at a time."],
      subsections: [
        {
          heading: "By renderer",
          paragraphs: [
            "Each renderer was measured over a thousand renders of the same document in a warm isolate.",
            "The figures are illustrative rather than a benchmark, and they move with the size of the document more than with anything else.",
          ],
        },
        {
          heading: "By page count",
          paragraphs: [
            "Pagination is linear in the number of elements laid out, so a document twice as long takes roughly twice as long to render.",
            "The page ceiling bounds pagination itself, which is what keeps a runaway document from costing more than its budget.",
          ],
        },
      ],
    },
    {
      heading: "Method",
      paragraphs: [
        "A heading keeps its section with it, so a head is never stranded at the foot of a page with its first paragraph on the next.",
        "The running header and footer are laid out once and repeated on every page, outside the flowing content, and the footer's page numbers are substituted as each page is written.",
        "The outline a viewer shows beside the pages is read off the headings themselves, nested exactly as the structure tree nests their sections.",
      ],
      subsections: [
        {
          heading: "Sampling",
          paragraphs: [
            "Every render started from the same document definition, so the only variable between runs was the isolate's own state.",
            "Cold starts were excluded, because they measure the platform rather than the renderer.",
            "The first ten renders of each run were discarded as warm-up, and the median of the rest is the figure reported.",
          ],
        },
        {
          heading: "Tagging",
          paragraphs: [
            "The document is tagged, so a screen reader follows its structure tree rather than the order things were drawn in.",
            "Each drawing in the reading order carries the words a reader announces in its place; the panel behind the callout is decoration and is left out.",
            "The header and footer are pagination artifacts, outside the structure tree, which is why nothing a reader must hear is put there.",
          ],
        },
      ],
    },
    {
      heading: "Appendix",
      paragraphs: [
        "The letterhead mark is an SVG converted to paths by the asset build's marks step, so no Worker ever parses XML to draw it.",
        "The palette names the colours of the headings, the rules and the letterhead once, and the engine reads the names rather than carrying values around.",
        "Colour is decoration here: nothing in this report is told apart by colour alone.",
      ],
      subsections: [],
    },
  ],
};
