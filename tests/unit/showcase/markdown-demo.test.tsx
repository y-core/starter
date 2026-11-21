/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { rawHtml } from "@y-core/forge/html";
import { attrOf, attrsOf, elementOf, innerOf, render, tagOf } from "@y-core/forge/testing";

import { MarkdownDemo } from "../../../src/showcase/views/markdown-demo";

const TASKS = { source: "- [ ] a\n- [x] b", rendering: rawHtml("<ul>t</ul>"), done: 1, total: 2 };

const page = () =>
  render(<MarkdownDemo data={{ source: "a < b & c", preview: rawHtml("<p>x</p>"), tasks: TASKS, pages: { "theme customiser": "/t" } }} />);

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

  it("styles the preview with forge's markdown sheet", async () => {
    expect(attrOf(tagOf(await page(), 'id="show-markdown-preview"'), "class").split(" ")).toContain("markdown");
  });

  it("marks the source textarea for the markdown editing keys inside the markdown scope", async () => {
    const html = await page();

    expect([attrOf(tagOf(html, 'name="source"'), "data-markdown"), attrOf(tagOf(html, 'data-scope="show-markdown"'), "data-scope")]).toEqual([
      "",
      "show-markdown",
    ]);
  });

  it("posts the task form to the task action on change, replacing its own contents", async () => {
    const form = tagOf(await page(), 'id="show-markdown-tasks"');

    expect(["hx-post", "hx-target", "hx-swap", "hx-trigger"].map((name) => attrOf(form, name))).toEqual([
      "/showcase/markdown/tasks",
      "#show-markdown-tasks",
      "innerHTML",
      "change",
    ]);
  });

  it("carries the task source in a hidden field, then the rendering and the tally", async () => {
    const form = elementOf(await page(), "form", 'id="show-markdown-tasks"');

    expect([tagOf(form, 'type="hidden"'), innerOf(elementOf(form, "div")), elementOf(form, "p")]).toEqual([
      '<input type="hidden" name="source" value="- [ ] a\n- [x] b">',
      "<ul>t</ul>",
      '<p class="text-sm text-muted-foreground">1 of 2 done</p>',
    ]);
  });

  it("posts the CodeMirror pane's textarea to the preview action on debounced input, replacing the viewer's contents", async () => {
    const textarea = tagOf(await page(), 'data-ref="markdown-viewport-source"');

    expect(["name", "hx-post", "hx-target", "hx-swap", "hx-trigger"].map((name) => attrOf(textarea, name))).toEqual([
      "source",
      "/showcase/markdown/preview",
      "#show-markdown-viewer",
      "innerHTML",
      "input changed delay:300ms",
    ]);
  });

  it("hands the editor pane the wiki page map as JSON, entity-escaped", async () => {
    expect(attrOf(tagOf(await page(), 'data-ref="markdown-viewport"'), "data-wiki-pages")).toBe("{&quot;theme customiser&quot;:&quot;/t&quot;}");
  });

  it("renders the style markdown toggle as a disabled, checked checkbox, and the editor's scroller hidden, until CodeMirror arrives", async () => {
    const html = await page();
    expect([attrsOf(html, 'data-ref="markdown-viewport-styled"'), attrsOf(html, 'data-ref="markdown-viewport-scroller"')]).toEqual([
      { "data-slot": "toggle-input", type: "checkbox", checked: "", "data-ref": "markdown-viewport-styled", disabled: "" },
      { "data-ref": "markdown-viewport-scroller", hidden: "" },
    ]);
  });

  it("renders the show HTML toggle as a disabled, unchecked checkbox until CodeMirror arrives", async () => {
    expect(attrsOf(await page(), 'data-ref="markdown-viewport-html"')).toEqual({
      "data-slot": "toggle-input",
      type: "checkbox",
      "data-ref": "markdown-viewport-html",
      disabled: "",
    });
  });

  it("renders the autosave status as a readout, with its text before the editor loads", async () => {
    const status = elementOf(await page(), "output", 'data-ref="markdown-viewport-saved"');
    expect([attrOf(status, "aria-live"), innerOf(status)]).toEqual(["off", "Autosave starts when the editor loads."]);
  });
});
