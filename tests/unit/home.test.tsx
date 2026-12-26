/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { createContributionSlots } from "@y-core/forge/app";
import { render } from "@y-core/forge/testing";
import { Button } from "@y-core/forge/ui/core";

import type { HomeContribution } from "../../src/controllers/home";
import type { HomeContent } from "../../src/model/types";
import { HomeView } from "../../src/views/home";

// warden-allow forge-consumption-upgrade-cast — other copy, holding only the fields the view reads
const CONTENT = { hero: { headline: "Ship <fast> & well", subtext: 'Notes on "craft"' } } as unknown as HomeContent;

function hero(ctaRow = ""): string {
  return (
    '<section id="home" class="mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:px-10 lg:py-24">' +
    '<div class="space-y-8">' +
    '<p class="text-sm font-semibold tracking-eyebrow text-primary uppercase">Digital Product Studio</p>' +
    '<div class="space-y-5">' +
    '<p class="max-w-xl font-serif text-4xl leading-tight text-balance text-foreground sm:text-5xl">Ship &lt;fast&gt; &amp; well</p>' +
    '<p class="max-w-lg text-base leading-relaxed text-pretty text-muted-foreground">Notes on &quot;craft&quot;</p>' +
    "</div>" +
    ctaRow +
    "</div>" +
    "</section>"
  );
}

describe("HomeView", () => {
  it("renders a plain hero, with no call-to-action row, when nothing is contributed", async () => {
    expect(await render(<HomeView content={CONTENT} ctas={[]} sections={[]} />)).toBe(`<div>${hero()}</div>`);
  });

  it("renders a primary call to action as forge's default button and a secondary one as its outline", async () => {
    const html = await render(
      <HomeView
        content={CONTENT}
        ctas={[
          { label: "Go", href: "#go", emphasis: "primary" },
          { label: "Ask", href: "#ask", emphasis: "secondary" },
        ]}
        sections={[]}
      />,
    );
    const primary = await render(
      <Button asChild={true} size='lg'>
        <a href='#go'>Go</a>
      </Button>,
    );
    const outline = await render(
      <Button asChild={true} size='lg' tone='neutral' appearance='outline'>
        <a href='#ask'>Ask</a>
      </Button>,
    );

    expect(html).toBe(`<div>${hero(`<div class="flex flex-wrap justify-center gap-4 lg:justify-start">${primary}${outline}</div>`)}</div>`);
  });

  it("renders the contributed sections in order, after the hero", async () => {
    const html = await render(<HomeView content={CONTENT} ctas={[]} sections={[<section id='one' />, <section id='two' />]} />);

    expect(html).toBe(`<div>${hero()}<section id="one"></section><section id="two"></section></div>`);
  });
});

describe("the home slot", () => {
  it("returns contributions in list order", () => {
    const first: HomeContribution = { ctas: [], section: async () => <section id='first' /> };
    const second: HomeContribution = { ctas: [], section: async () => <section id='second' /> };
    const slots = createContributionSlots<{ home: HomeContribution }>([{ home: [first] }, { home: [second] }]);

    expect(slots.contributions("home")).toEqual([first, second]);
  });
});
