/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { attrOf, elementOf, innerOf, render } from "@y-core/forge/testing";

import { OfflineView } from "../../src/views/offline";

describe("OfflineView", () => {
  it('headlines the page "You are offline"', async () => {
    const html = await render(<OfflineView homeHref='/' />);
    expect(innerOf(elementOf(html, "h1"))).toBe("You are offline");
  });

  it("links back to the home page", async () => {
    const html = await render(<OfflineView homeHref='/' />);
    expect(attrOf(elementOf(html, "a"), "href")).toBe("/");
  });
});
