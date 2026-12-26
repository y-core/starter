/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { readAttribute, findElement, readInnerMarkup, render } from "@y-core/forge/testing";

import type { AuthRefusalContent } from "../../../src/auth/model/types";
import { AuthRefusalView } from "../../../src/auth/views/refusal";

const CONTENT = { figure: "403", title: "Staff only", description: "Ask an administrator for access.", actionLabel: "Back to your account" };

function view(content = CONTENT, actionHref = "/me") {
  // warden-allow forge-consumption-upgrade-cast — other copy than the shipped literal the content type is made of
  return render(<AuthRefusalView content={content as unknown as AuthRefusalContent} actionHref={actionHref} actionRef='refusal-action' />);
}

describe("AuthRefusalView", () => {
  it("heads the page with the given title as its one h1", async () => {
    const html = await view();

    expect(readInnerMarkup(findElement(html, "h1"))).toBe("Staff only");
    expect(html.match(/<h1\b/g)).toHaveLength(1);
  });

  it("shows the given figure above the title and the description beneath it", async () => {
    const html = await view();

    expect(readInnerMarkup(findElement(html, "span", 'data-slot="empty-state-figure"'))).toBe("403");
    expect(readInnerMarkup(findElement(html, "p", 'data-slot="empty-state-description"'))).toBe("Ask an administrator for access.");
    expect(html.indexOf("403")).toBeLessThan(html.indexOf("Staff only"));
    expect(html.indexOf("Staff only")).toBeLessThan(html.indexOf("Ask an administrator for access."));
  });

  it("links to the action it was given, under the given label and ref", async () => {
    const link = findElement(await view(), "a", 'data-ref="refusal-action"');

    expect(readAttribute(link, "href")).toBe("/me");
    expect(readInnerMarkup(link)).toBe("Back to your account");
  });

  it("entity-encodes markup in its copy and its href rather than rendering it", async () => {
    const html = await view({ ...CONTENT, title: "<b>Staff</b> & co" }, '/me?a=1&b="2"');

    expect(readInnerMarkup(findElement(html, "h1"))).toBe("&lt;b&gt;Staff&lt;/b&gt; &amp; co");
    expect(readAttribute(findElement(html, "a", 'data-ref="refusal-action"'), "href")).toBe("/me?a=1&amp;b=&quot;2&quot;");
  });
});
