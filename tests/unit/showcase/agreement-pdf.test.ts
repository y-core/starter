import { describe, expect, it } from "bun:test";

import { describePdfLayout, PageBreak, Spacer, Stack } from "@y-core/forge/render/pdf";
import type { PdfContent, PdfDocument, PdfLayoutNode, PdfLayoutText } from "@y-core/forge/render/pdf";

import { SHOWCASE_AGREEMENT } from "../../../src/showcase/model/agreement";
import { agreementPdf } from "../../../src/showcase/views/agreement-pdf";

interface Descriptor {
  type: unknown;
  props: { children?: unknown; [prop: string]: unknown };
}

const isDescriptor = (value: unknown): value is Descriptor => typeof value === "object" && value !== null && "type" in value && "props" in value;

const served = () => agreementPdf(SHOWCASE_AGREEMENT);

const topLevel = (document: PdfDocument): Descriptor[] => {
  const { content } = document;
  if (!isDescriptor(content) || !Array.isArray(content.props.children)) throw new Error("the agreement's content is not one JSX fragment");
  return content.props.children.flat().filter(isDescriptor);
};

const withChildren = (document: PdfDocument, edit: (children: Descriptor[]) => Descriptor[]): PdfDocument => {
  const content = document.content as Descriptor;
  return { ...document, content: { ...content, props: { ...content.props, children: edit(topLevel(document)) } } as PdfContent };
};

const pagesOf = (document: PdfDocument = served().document): PdfLayoutNode[][] => {
  const described = describePdfLayout(document, served().options);
  if (!described.ok) throw new Error(described.error.message);
  return described.data.pages.map((page) => [...page.nodes]);
};

const textsOf = (nodes: readonly PdfLayoutNode[]): PdfLayoutText[] => nodes.flatMap((node) => (node.kind === "text" ? [node] : []));

const textOn = (nodes: readonly PdfLayoutNode[], text: string): PdfLayoutText => {
  const found = textsOf(nodes).find((node) => node.text === text);
  if (found === undefined) throw new Error(`no text "${text}" on the page`);
  return found;
};

const SCHEDULE_TEXT = [
  "SCHEDULE A — SIGNATURES",
  ...SHOWCASE_AGREEMENT.schedule.paragraphs.map((paragraph) => paragraph.split(" ")[0] ?? ""),
  "For the provider",
  "For the client",
];

describe("agreementPdf", () => {
  it("is authored through the PDF JSX runtime, its content a descriptor rather than lowered elements", () => {
    const { content } = served().document;
    expect(Array.isArray(content)).toBe(false);
    expect(isDescriptor(content)).toBe(true);
  });

  it("writes the title, author, subject and keywords into the info metadata, tagged in British English within three pages", () => {
    const { document, options } = served();
    expect(document.title).toBe("Service agreement");
    expect(options.info).toEqual({
      title: "Service agreement",
      author: "Forge Studio",
      subject: "How the showcase lays out a signed agreement with the PDF renderer's layout primitives",
      keywords: "pdf, jsx, agreement, showcase",
    });
    expect([options.tagged, options.metadata, options.lang, options.maxPages]).toEqual([true, "standard", "en-GB", 3]);
  });

  it("lays out onto exactly two pages", () => {
    expect(pagesOf()).toHaveLength(2);
  });

  it("breaks the page before the schedule, so page two opens on its heading and page one holds none of it", () => {
    const [first = [], second = []] = pagesOf();
    expect(textsOf(second)[0]?.text).toBe("SCHEDULE A — SIGNATURES");
    expect(
      textsOf(first)
        .filter((node) => SCHEDULE_TEXT.some((text) => node.text.startsWith(text)))
        .map((node) => node.text),
    ).toEqual([]);
  });

  it("moves the schedule's paragraphs and signatures to the next page whole where they would straddle the break, which a plain fragment of them does not", () => {
    const document = served().document;
    const fragment = (document.content as Descriptor).type;
    const straddling = (asFragment: boolean) =>
      withChildren(document, (children) =>
        children.map((child, index) => {
          if (child.type === PageBreak) return { type: Spacer, props: { height: 250 } };
          if (index !== children.length - 1) return child;
          const headless = [child.props.children].flat().slice(1);
          return { ...child, ...(asFragment ? { type: fragment } : {}), props: { ...child.props, children: headless } };
        }),
      );
    const holding = (pages: PdfLayoutNode[][]) =>
      new Set(SCHEDULE_TEXT.slice(1).map((text) => pages.findIndex((page) => textsOf(page).some((node) => node.text.startsWith(text)))));
    expect(holding(pagesOf(straddling(true)))).toEqual(new Set([0, 1]));
    expect(holding(pagesOf(straddling(false)))).toEqual(new Set([1]));
  });

  it("sets both signature labels, the signed cell's value, and a rule to sign the blank cell on", () => {
    const second = pagesOf()[1] ?? [];
    const labels = textsOf(second)
      .filter((node) => node.tag === "label")
      .map((node) => node.text);
    expect(labels).toEqual(["For the provider", "For the client"]);
    expect(textOn(second, "Forge Studio").tag).toBe("value");
    expect(second.filter((node) => node.kind === "path" && node.tag === "value")).toHaveLength(1);
  });

  it("lists every undertaking beside its mark", () => {
    const first = pagesOf()[0] ?? [];
    for (const { label } of SHOWCASE_AGREEMENT.undertakings) expect(textOn(first, label).tag).toBe("value");
    const marks = new Set(first.flatMap((node) => (node.kind === "path" && node.tag === "mark" ? [node.alt] : [])));
    expect(SHOWCASE_AGREEMENT.undertakings.every(({ mark }) => marks.has(mark))).toBe(true);
  });

  it("sets each question's label and every option it offers", () => {
    const first = pagesOf()[0] ?? [];
    for (const choice of SHOWCASE_AGREEMENT.choices) {
      expect(textOn(first, choice.label).tag).toBe("label");
      for (const option of choice.options) expect(textOn(first, option.label).tag).toBe("value");
    }
  });

  it("insets the undertakings box's text by its 12-point padding from the content box", () => {
    const first = pagesOf()[0] ?? [];
    expect(textOn(first, "Undertakings").x - textOn(first, "PARTIES").x).toBe(12);
  });

  it("spaces each of the clause stack's children by its 8-point gap", () => {
    const span = (pages: PdfLayoutNode[][]) => textOn(pages[0] ?? [], "Termination").y - textOn(pages[0] ?? [], "Scope").y;
    const ungapped = withChildren(served().document, (children) =>
      children.map((child) => (child.type === Stack ? { ...child, props: { ...child.props, gap: 0 } } : child)),
    );
    expect(span(pagesOf()) - span(pagesOf(ungapped))).toBe(5 * 8);
  });

  it("holds 24 points open before the option groups with its spacer", () => {
    const billing = (pages: PdfLayoutNode[][]) => textOn(pages[0] ?? [], "Billing cycle").y;
    const unspaced = withChildren(served().document, (children) => children.filter((child) => child.type !== Spacer));
    expect(billing(pagesOf()) - billing(pagesOf(unspaced))).toBe(24);
  });
});
