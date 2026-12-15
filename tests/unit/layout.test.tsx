/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { findElement, findElements, render } from "@y-core/forge/testing";
import { createPrimaryNav } from "@y-core/forge/ui/chrome";

import type { AppPrimaryNav } from "../../src/app/types";
import { Layout } from "../../src/views/layout";

const CTX = { nonce: "n", nav: { activeFilters: [], slots: {} } };

function renderLayout(primaryNav: AppPrimaryNav, contentOwnsMain = false): Promise<string> {
  return render(
    <Layout ctx={CTX} meta={{ title: "Forge Studio" }} primaryNav={primaryNav} homeHref='/' contentOwnsMain={contentOwnsMain}>
      <p>Page</p>
    </Layout>,
  );
}

describe("Layout — the footer nav", () => {
  it("renders no footer nav when nothing contributes a footer link", async () => {
    expect(findElement(await renderLayout(createPrimaryNav([])), "nav", 'aria-label="Footer"')).toBe("");
  });

  it("renders exactly the contributed link, at its resolved href", async () => {
    const nav: AppPrimaryNav = createPrimaryNav([{ items: [], hrefs: { alpha: "/alpha" }, footer: [{ label: "Alpha", href: "alpha" }] }]);

    expect(findElement(await renderLayout(nav), "nav", 'aria-label="Footer"')).toBe(
      '<nav class="flex flex-wrap justify-center gap-6 text-sm" aria-label="Footer"><a href="/alpha" class="text-muted-foreground hover:text-foreground motion-safe:transition">Alpha</a></nav>',
    );
  });
});

describe("Layout — the content region", () => {
  it("wraps the page in its own <main> when the content brings none", async () => {
    const html = await renderLayout(createPrimaryNav([]));

    expect(findElements(html, "main")).toEqual(['<main id="main-content" class="flex min-h-0 flex-1 flex-col"><p>Page</p></main>']);
    expect(findElements(html, "div", 'id="main-content"')).toEqual([]);
  });

  it("wraps content that brings its own <main> in a plain div, keeping the skip link's target", async () => {
    const html = await renderLayout(createPrimaryNav([]), true);

    expect(findElements(html, "main")).toEqual([]);
    expect(findElements(html, "div", 'id="main-content"')).toEqual([
      '<div id="main-content" class="flex min-h-0 flex-1 flex-col"><p>Page</p></div>',
    ]);
  });
});
