/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { rawHtml } from "@y-core/forge/html";
import { attrOf, elementOf, innerOf, render, tagOf } from "@y-core/forge/testing";

import { MarkdownDemo } from "../../../src/showcase/views/markdown-demo";

const page = () => render(<MarkdownDemo data={{ source: "a < b & c", preview: rawHtml("<p>x</p>") }} />);

describe("MarkdownDemo", () => {
  it("heads the page Markdown", async () => {
    expect(innerOf(elementOf(await page(), "h1"))).toBe("Markdown");
  });

  it("posts the source textarea to the preview action on debounced input, replacing the preview's contents", async () => {
    const textarea = tagOf(await page(), 'name="source"');

    expect(["name", "hx-post", "hx-target", "hx-swap", "hx-trigger"].map((name) => attrOf(textarea, name))).toEqual([
      "source",
      "/showcase/markdown/preview",
      "#show-markdown-preview",
      "innerHTML",
      "input changed delay:300ms",
    ]);
  });

  it("prints the source into the textarea entity-escaped", async () => {
    expect(innerOf(elementOf(await page(), "textarea"))).toBe("a &lt; b &amp; c");
  });

  it("places the preview markup inside the preview element unescaped", async () => {
    expect(innerOf(elementOf(await page(), "div", 'id="show-markdown-preview"'))).toBe("<p>x</p>");
  });
});
