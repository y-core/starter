import type { Agreement } from "./types";

/** The one agreement the showcase sets as a PDF authored in JSX. @public */
export const SHOWCASE_AGREEMENT: Agreement = {
  title: "Service agreement",
  reference: "FS-AGR-0007",
  author: "Forge Studio",
  subject: "How the showcase lays out a signed agreement with the PDF renderer's layout primitives",
  keywords: "pdf, jsx, agreement, showcase",
  parties: [
    { label: "Provider", value: "Forge Studio", span: 6 },
    { label: "Client", value: "Ada Lovelace", span: 6 },
  ],
  clauses: [
    {
      heading: "Scope",
      paragraphs: [
        "The provider designs, builds and documents the client's site, to the brief both parties signed before this agreement.",
        "Work outside that brief is quoted separately, and begins only once the client accepts the quote in writing.",
      ],
    },
    { heading: "Fees", paragraphs: ["Fees are invoiced monthly in arrears and fall due thirty days after each invoice is issued."] },
    {
      heading: "Termination",
      paragraphs: ["Either party may end this agreement on thirty days' written notice; work done up to that date is invoiced at the agreed rate."],
    },
  ],
  undertakings: [
    { label: "Data stays in the agreed region.", mark: "ticked" },
    { label: "Pages meet the brief's access standard.", mark: "ticked" },
    { label: "Work may be subcontracted.", mark: "crossed" },
  ],
  choices: [
    {
      label: "Billing cycle",
      options: [
        { label: "Monthly", mark: "ticked" },
        { label: "Quarterly", mark: "empty" },
        { label: "On completion", mark: "empty" },
      ],
    },
    {
      label: "Support",
      options: [
        { label: "None", mark: "empty" },
        { label: "Business hours", mark: "ticked" },
        { label: "Around the clock", mark: "empty" },
      ],
    },
  ],
  schedule: {
    heading: "Schedule A — signatures",
    paragraphs: [
      "This schedule opens on a page of its own and is kept whole, so its wording and the lines signed beneath it are never parted by a page break.",
      "By signing, each party confirms it has read the clauses and the undertakings above and accepts them.",
    ],
  },
  signatures: [
    { label: "For the provider", value: "Forge Studio" },
    { label: "For the client", blank: true },
  ],
};
