import { describe, expect, it } from "bun:test";

import { v } from "@y-core/forge/validation";

import {
  MarkdownPreviewSchema,
  MarkdownTasksSchema,
  renderShowcaseMarkdown,
  renderShowcaseTasks,
  renderShowcaseViewportHtml,
  tickShowcaseTasks,
} from "../../../src/showcase/model/markdown";

const render = (source: string) => String(renderShowcaseMarkdown(source, { "theme customizer": "/t" }));

describe("renderShowcaseMarkdown callouts", () => {
  it("renders a titled NOTE as an aside whose title is not repeated in the body", () => {
    expect(render("> [!NOTE] Heads up\n> Body text.")).toBe(
      '<aside class="callout callout-note"><p class="callout-title">Heads up</p>\n<p>Body text.</p>\n</aside>',
    );
  });

  it("renders a TIP callout with its own kind class", () => {
    expect(render("> [!TIP] T\n> b")).toBe('<aside class="callout callout-tip"><p class="callout-title">T</p>\n<p>b</p>\n</aside>');
  });

  it("reads the kind case-insensitively and omits the title paragraph when none is given", () => {
    expect(render("> [!note]\n> Untitled.")).toBe('<aside class="callout callout-note">\n<p>Untitled.</p>\n</aside>');
  });

  it("leaves a kind outside the dialect as a plain blockquote", () => {
    expect(render("> [!danger] Nope\n> Stays a quote.")).toBe("<blockquote>\n<p>[!danger] Nope<br>\nStays a quote.</p>\n</blockquote>");
  });
});

describe("renderShowcaseMarkdown wiki links", () => {
  it("links a known page under its alias and unwraps an unknown one to plain text", () => {
    expect(render("See [[Theme customizer|the theme]] and [[Nowhere]].")).toBe(
      '<p>See <a href="/t" class="wiki-link">the theme</a> and Nowhere.</p>',
    );
  });

  it("resolves a target regardless of case and surrounding space, keeping the target as written for the label", () => {
    expect(render("[[ THEME customizer ]]")).toBe('<p><a href="/t" class="wiki-link"> THEME customizer </a></p>');
  });

  it("leaves an embed as text", () => {
    expect(render("![[x]]")).toBe("<p>![[x]]</p>");
  });
});

describe("renderShowcaseMarkdown hostile input", () => {
  it("keeps a raw script element as escaped text", () => {
    expect(render("<script>alert(1)</script>")).toBe("<p>&#x3C;script>alert(1)&#x3C;/script></p>");
  });

  it("keeps a raw img with an onerror handler as escaped text", () => {
    expect(render('<img src=x onerror="alert(1)">')).toBe('<p>&#x3C;img src=x onerror="alert(1)"></p>');
  });

  it("unwraps a link to a javascript: URL to its text", () => {
    expect(render("[click](javascript:alert(1))")).toBe("<p>click</p>");
  });

  it("keeps an https image and drops an http one", () => {
    expect(render("![alt](https://example.com/a.png) ![bad](http://example.com/a.png)")).toBe(
      '<p><img src="https://example.com/a.png" alt="alt"> </p>',
    );
  });
});

describe("renderShowcaseMarkdown svg fences", () => {
  it("renders a well-formed svg fence as sanitized inline svg, stripping script and handlers and prefixing ids", () => {
    const fence =
      '```svg\n<svg viewBox="0 0 10 10" onload="alert(1)"><script>alert(1)</script><circle id="dot" cx="5" cy="5" r="4" onerror="alert(1)"/><use href="#dot"/></svg>\n```';

    const html = render(fence);
    const id = /<circle id="(gv-[0-9a-z]+-dot)"/.exec(html)?.[1];

    expect(html).toBe(`<svg viewBox="0 0 10 10"><circle id="${id}" cx="5" cy="5" r="4"></circle><use href="#${id}"></use></svg>`);
  });

  it("falls back to an escaped code block when the svg does not parse", () => {
    expect(render("```svg\n<svg><foo\n```")).toBe('<pre><code class="language-svg">&#x3C;svg>&#x3C;foo\n</code></pre>');
  });
});

describe("renderShowcaseMarkdown CommonMark and GFM blocks", () => {
  it("renders another fenced language as an escaped code block", () => {
    expect(render("```js\nlet a = 1 < 2;\n```")).toBe('<pre><code class="language-js">let a = 1 &#x3C; 2;\n</code></pre>');
  });

  it("renders a task list with disabled checkboxes", () => {
    expect(render("- [x] done\n- [ ] todo")).toBe(
      '<ul class="contains-task-list">\n<li class="task-list-item"><input type="checkbox" checked disabled> done</li>\n<li class="task-list-item"><input type="checkbox" disabled> todo</li>\n</ul>',
    );
  });

  it("renders a table carrying its column alignment", () => {
    expect(render("| a | b |\n| :-: | - |\n| 1 | 2 |")).toBe(
      '<table>\n<thead>\n<tr>\n<th align="center">a</th>\n<th>b</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td align="center">1</td>\n<td>2</td>\n</tr>\n</tbody>\n</table>',
    );
  });

  it("renders a footnote reference and its definition section with a back reference", () => {
    expect(render("x[^1]\n\n[^1]: note")).toBe(
      '<p>x<sup><a href="#user-content-fn-1" id="user-content-fnref-1" data-footnote-ref aria-describedby="footnote-label">1</a></sup></p>\n<section data-footnotes class="footnotes"><h3 class="sr-only" id="footnote-label">Footnotes</h3>\n<ol>\n<li id="user-content-fn-1">\n<p>note <a href="#user-content-fnref-1" data-footnote-backref="" aria-label="Back to reference 1" class="data-footnote-backref">↩</a></p>\n</li>\n</ol>\n</section>',
    );
  });
});

describe("renderShowcaseMarkdown render options", () => {
  it("marks an inline link nofollow noopener", () => {
    expect(render("[a](https://example.com)")).toBe('<p><a href="https://example.com" rel="nofollow noopener">a</a></p>');
  });

  it("writes no rel on a wiki link, which is internal", () => {
    expect(render("[[Theme customizer]]")).toBe('<p><a href="/t" class="wiki-link">Theme customizer</a></p>');
  });

  it("renders a level-one heading as h2, since the page owns the h1", () => {
    expect(render("# T")).toBe("<h2>T</h2>");
  });

  it("renders a level-six heading as h6, the deepest level there is", () => {
    expect(render("###### T")).toBe("<h6>T</h6>");
  });

  it("writes a soft line break as a br", () => {
    expect(render("a\nb")).toBe("<p>a<br>\nb</p>");
  });
});

describe("renderShowcaseTasks", () => {
  it("writes each task box as a task field in a label, its value the box's 1-based line", () => {
    expect(String(renderShowcaseTasks("- [x] a\n\n- [ ] b", {}).rendering)).toBe(
      '<ul class="contains-task-list">\n<li class="task-list-item">\n<p><label><input type="checkbox" name="task" value="1" checked> a</label></p>\n</li>\n<li class="task-list-item">\n<p><label><input type="checkbox" name="task" value="3"> b</label></p>\n</li>\n</ul>',
    );
  });

  it("counts the boxes and the ticked ones, nested boxes included", () => {
    const { done, total } = renderShowcaseTasks("- [x] a\n  - [x] b\n- [ ] c\n- d", {});
    expect({ done, total }).toEqual({ done: 2, total: 3 });
  });
});

describe("tickShowcaseTasks", () => {
  it("ticks the box on each posted line", () => {
    expect(tickShowcaseTasks("- [ ] a\n- [ ] b", [2])).toEqual({ ok: true, data: "- [ ] a\n- [x] b" });
  });

  it("unticks every box whose line is not posted", () => {
    expect(tickShowcaseTasks("- [x] a\n- [X] b", [])).toEqual({ ok: true, data: "- [ ] a\n- [ ] b" });
  });

  it("refuses with the posted lines that hold no box, leaving the source alone", () => {
    expect(tickShowcaseTasks("- [ ] a\n\ntext", [1, 3, 9])).toEqual({ ok: false, error: [3, 9] });
  });
});

describe("MarkdownTasksSchema", () => {
  const parse = (input: unknown) => {
    const result = v.safeParse(MarkdownTasksSchema, input);
    return result.success ? result.output : null;
  };

  it("reads a lone task value as a one-line list", () => {
    expect(parse({ source: "a", task: "3" })).toEqual({ source: "a", task: [3] });
  });

  it("reads repeated task values as a list of lines", () => {
    expect(parse({ source: "a", task: ["1", "4"] })).toEqual({ source: "a", task: [1, 4] });
  });

  it("reads an absent task field as no ticked lines", () => {
    expect(parse({ source: "a" })).toEqual({ source: "a", task: [] });
  });

  it("refuses a task value holding a non-digit", () => {
    expect(parse({ source: "a", task: "x7" })).toBeNull();
  });

  it("refuses line zero, since lines count from one", () => {
    expect(parse({ source: "a", task: "0" })).toBeNull();
  });

  it("refuses an undeclared field", () => {
    expect(parse({ source: "a", extra: "b" })).toBeNull();
  });
});

describe("MarkdownPreviewSchema", () => {
  it("accepts a source of exactly ten thousand characters", () => {
    expect(v.safeParse(MarkdownPreviewSchema, { source: "a".repeat(10000) }).success).toBe(true);
  });

  it("refuses a source of ten thousand and one characters", () => {
    expect(v.safeParse(MarkdownPreviewSchema, { source: "a".repeat(10001) }).success).toBe(false);
  });

  it("trims the source and normalizes CRLF to LF", () => {
    const result = v.safeParse(MarkdownPreviewSchema, { source: "  a\r\nb  " });
    expect(result.success ? result.output : null).toEqual({ source: "a\nb" });
  });
});

describe("renderShowcaseViewportHtml", () => {
  it("anchors each top-level block to its source line, as the viewport's html rendering keeps the reader's place by", () => {
    expect(renderShowcaseViewportHtml("# Title\n\nSee [[Markdown]].", { markdown: "/m" })).toBe(
      '<h2 data-line="1">Title</h2>\n<p data-line="3">See <a href="/m" class="wiki-link">Markdown</a>.</p>',
    );
  });
});
