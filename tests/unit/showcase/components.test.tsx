/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

import { assets } from "@assets";
import {
  readAttribute,
  readAttributes,
  readClasses,
  findElement,
  findElements,
  readInnerMarkup,
  render,
  findTag,
  findTags,
} from "@y-core/forge/testing";
import { LABEL_DEFAULTS, TONES } from "@y-core/forge/ui/contracts";
import { Flash } from "@y-core/forge/ui/server";

import { TOAST_CYCLE_SCOPE } from "../../../src/showcase/model/toast-contract";
import { TURNSTILE_DEMO_DEFAULTS } from "../../../src/showcase/model/turnstile";
import { SECTIONS } from "../../../src/showcase/views/catalog";
import { PAGE_ORDER, ShowcaseContent } from "../../../src/showcase/views/components";
import type { ShowcasePage } from "../../../src/showcase/views/types";
import { sectionBodies } from "./coverage.fixture";

const page = (which: ShowcasePage = "index") => render(<ShowcaseContent data={{ turnstile: TURNSTILE_DEMO_DEFAULTS }} page={which} />);

const pageOf = (id: string): ShowcasePage => SECTIONS.find((section) => section.id === id)?.page ?? "index";

const bodyOf = async (id: string) => sectionBodies(await page(pageOf(id))).get(id) ?? "";

// Read off the manifest rather than spelled out, because the sprite path carries a content hash.
const spritePath = assets.path("svg/sprite.svg");

const railToggleRefs = [`${spritePath}#icon-panel-open`, `${spritePath}#icon-panel-close`];

const badgeChips = (html: string) =>
  findElements(html, "span", 'data-slot="badge"').map((chip) => ({ tag: findTag(chip), label: readInnerMarkup(chip) }));

const axesOf = (html: string, slot: string) =>
  findTags(html, `data-slot="${slot}"`).map((tag) => [readAttribute(tag, "data-side"), readAttribute(tag, "data-align")]);

const pagesRail = (html: string) => html.slice(0, html.indexOf("<h1"));

const tocRail = (html: string) => html.slice(html.indexOf('data-scope="show-toc"'));

const PAGE_LABELS: Record<ShowcasePage, string> = {
  index: "Catalog",
  interactive: "Interactive",
  runtime: "Runtime",
  htmx: "HTMX",
  turnstile: "Turnstile",
  chrome: "Chrome",
};

describe("ShowcaseContent", () => {
  it("renders no landmark of the shell's, and the page's own prerequisite on every page", async () => {
    for (const which of PAGE_ORDER) {
      const out = await page(which);
      expect(out.match(/<main[\s>]/g)).toBeNull();
      expect(readInnerMarkup(findElement(out, "h1"))).toBe(`UI Component Showcase — ${PAGE_LABELS[which]}`);
      expect(findTag(out, 'id="flash-container"')).toBe(
        '<section data-slot="toast-container" data-scope="toast-container" data-position="bottom-right" aria-label="Notifications" class="pointer-events-none fixed z-50 flex max-h-dvh w-full max-w-sm flex-col gap-2 overflow-y-auto p-4 bottom-4 right-4 items-end" id="flash-container">',
      );
    }
  });

  it("splits the two navigations into two rails: the page list leading, that page's own bands trailing", async () => {
    for (const which of PAGE_ORDER) {
      const out = await page(which);
      const groupsIn = (html: string) => html.split('data-slot="navbar-group"').length - 1;
      const bands = new Set(SECTIONS.filter((section) => section.page === which).map((section) => section.group));
      expect({ page: which, pages: groupsIn(pagesRail(out)), toc: groupsIn(tocRail(out)) }).toEqual({ page: which, pages: 1, toc: bands.size });
      expect(findTag(findElement(pagesRail(out), "nav"))).toBe('<nav aria-label="Showcase pages" class="h-full">');
      expect(findTag(findElement(tocRail(out), "nav"))).toBe('<nav aria-label="On this page" class="h-full">');
    }
  });

  it("resolves each rail's own kind of key, so the page rail holds routes and the section rail fragments", async () => {
    const out = await page("interactive");
    const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1] ?? "");

    expect(hrefs(pagesRail(out))).toEqual([
      ...railToggleRefs,
      "/showcase/ui",
      "/showcase/ui/interactive",
      "/showcase/ui/runtime",
      "/showcase/ui/htmx",
      "/showcase/ui/turnstile",
      "/showcase/ui/chrome",
    ]);

    const anchors = hrefs(tocRail(out));
    expect(anchors.length).toBeGreaterThan(0);
    expect(anchors.filter((href) => !href.startsWith("#"))).toEqual(railToggleRefs);
  });

  it("links exactly the six showcase routes from the page rail, in page order, on every page", async () => {
    const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1] ?? "");
    for (const which of PAGE_ORDER) {
      expect({ page: which, hrefs: hrefs(pagesRail(await page(which))) }).toEqual({
        page: which,
        hrefs: [
          ...railToggleRefs,
          "/showcase/ui",
          "/showcase/ui/interactive",
          "/showcase/ui/runtime",
          "/showcase/ui/htmx",
          "/showcase/ui/turnstile",
          "/showcase/ui/chrome",
        ],
      });
    }
  });

  it("links every page from the rail, as a route rather than a fragment", async () => {
    const out = await page();
    const hrefs = ["/showcase/ui", "/showcase/ui/interactive", "/showcase/ui/runtime", "/showcase/ui/htmx", "/showcase/ui/chrome"];
    // eslint-disable-next-line forge/exact-markup-assertion -- a coverage sweep over the page list: the substring is how each route is looked for, and the rail's own link set is asserted exactly above
    expect(hrefs.filter((href) => !out.includes(`href="${href}"`))).toEqual([]);
  });

  it("links every catalog entry from the rail of the page that serves it, and no other", async () => {
    for (const which of PAGE_ORDER) {
      const out = await page(which);
      const linked = new Set([...tocRail(out).matchAll(/href="#([^"]+)"/g)].map((match) => match[1]));
      expect(SECTIONS.filter((section) => section.page === which && !linked.has(section.id)).map((section) => section.id)).toEqual([]);
      expect([...linked].filter((id) => SECTIONS.some((section) => section.id === id && section.page !== which))).toEqual([]);
    }
  });

  it("sizes each rail on its own flex item, not on the navbar inside it", async () => {
    const out = await page();

    expect(pagesRail(out).match(/<div data-scope="navbar"[^>]*>/)?.[0]).toBe(
      '<div data-scope="navbar" class="w-64 shrink-0 border-e border-border has-[[data-slot~=navbar]:not([open])]:w-auto has-[[data-slot~=navbar]:not([open])]:self-start has-[[data-slot~=navbar]:not([open])]:border-e-0 max-md:w-auto">',
    );
    expect(out.match(/<div data-scope="show-toc"[^>]*>/)?.[0]).toBe(
      '<div data-scope="show-toc" class="w-64 shrink-0 border-s border-border has-[[data-slot~=navbar]:not([open])]:w-auto has-[[data-slot~=navbar]:not([open])]:self-start has-[[data-slot~=navbar]:not([open])]:border-s-0 max-md:w-auto">',
    );

    for (const id of ["showcase-pages", "showcase-toc"]) {
      const navbarTag = out.match(new RegExp(`<[a-z]+[^>]*\\sid="${id}"[^>]*>`))?.[0];
      expect(navbarTag).toBeDefined();
      const navbarClasses = navbarTag?.match(/\sclass="([^"]*)"/)?.[1]?.split(/\s+/) ?? [];
      expect(navbarClasses.length).toBeGreaterThan(0);
      expect(navbarClasses).not.toContain("w-64");
      expect(navbarClasses).not.toContain("shrink-0");
    }
  });

  it("serves each band from the page its prerequisite names", async () => {
    expect(findTag(await page("index"), 'id="button"')).toBe('<section id="button" class="scroll-mt-24 space-y-4">');
    expect(findTag(await page("htmx"), 'id="htmx-demos"')).toBe('<section id="htmx-demos" class="scroll-mt-24 space-y-6">');
    expect(findTag(await page("chrome"), 'id="theme"')).toBe('<section id="theme" class="scroll-mt-24 space-y-4">');
    expect(findTag(await page("runtime"), 'data-scope="show-filter"')).toBe(
      '<div data-scope="show-filter" data-island-state="{&quot;query&quot;:&quot;&quot;}">',
    );
  });

  it("orders the lazy band after the resumable island", async () => {
    const out = await page("runtime");
    expect(out.indexOf('id="lazy"')).toBeGreaterThan(out.indexOf('id="resumable"'));
  });

  it("renders a section element for every catalog entry, across every page", async () => {
    const all = (await Promise.all(PAGE_ORDER.map((which) => page(which)))).join("");
    // eslint-disable-next-line forge/exact-markup-assertion -- a coverage sweep over the catalog: the substring is how a section is looked for across the joined pages, not a claim about the element it landed on
    const unrendered = SECTIONS.filter((section) => !all.includes(`id="${section.id}"`)).map((section) => section.id);
    expect(unrendered).toEqual([]);
  });

  it("marks the required label with the marker span, and only that label", async () => {
    const body = await bodyOf("label");
    expect([...body.matchAll(/<span data-slot="label-required"[^>]*>[^<]*<\/span>/g)].map((match) => match[0])).toEqual([
      '<span data-slot="label-required" aria-hidden="true" class="ms-0.5 text-destructive-text">*</span>',
    ]);
  });

  it("demonstrates every FormField part the coverage manifest names", async () => {
    const body = await bodyOf("form-field");
    const slots = new Set([...body.matchAll(/data-slot="([^"]*)"/g)].map((match) => match[1]));
    expect(["field-set", "field-legend", "field-content", "field-title", "field-separator"].filter((slot) => !slots.has(slot))).toEqual([]);
  });

  it("renders both legend kinds, the section heading and the inner label", async () => {
    const body = await bodyOf("form-field");
    expect([...body.matchAll(/<legend[^>]*>/g)].map((match) => match[0])).toEqual([
      '<legend data-slot="field-legend" data-as="legend" class="mb-3 font-medium text-base text-foreground">',
      '<legend data-slot="field-legend" data-as="label" class="mb-3 font-medium text-sm text-foreground">',
    ]);
  });

  it("places every menu popup on its declared side and alignment, defaulting the context menu", async () => {
    const body = await bodyOf("menu");
    expect(axesOf(body, "menu-popup")).toEqual([
      ["bottom", "start"],
      ["inline-end", "start"],
      ["top", "end"],
      ["bottom", "start"],
    ]);
  });

  it("renders one menu link row, as a menuitem anchor to the section", async () => {
    const body = await bodyOf("menu");
    expect(
      [...body.matchAll(/<a [^>]*data-slot="menu-link-item"[^>]*>/g)].map((match) => [
        readAttribute(match[0], "role"),
        readAttribute(match[0], "href"),
      ]),
    ).toEqual([["menuitem", "#menu"]]);
  });

  it("names the context menu popup literally, having no trigger to take a name from", async () => {
    const body = await bodyOf("menu");
    const popup = findTag(body, 'id="show-context-menu-popup"');
    expect({ label: readAttribute(popup, "aria-label"), labelledby: readAttributes(popup)["aria-labelledby"] }).toEqual({
      label: "Context actions",
      labelledby: undefined,
    });
  });

  it("wires the one submenu trigger to a popup nested inside the file menu", async () => {
    const body = await bodyOf("menu");
    expect(findTags(body, 'data-slot="menu-submenu-trigger"').map((tag) => readAttribute(tag, "commandfor"))).toEqual(["show-file-export"]);

    const nested = findElement(body, "div", 'id="show-file-menu"');
    expect([...nested.matchAll(/<[a-z]+ id="([^"]*)"[^>]*data-slot="menu-popup"/g)].map((match) => match[1])).toEqual([
      "show-file-menu",
      "show-file-export",
    ]);
  });

  it("renders the dialog anatomy in trigger, header, body, footer order with a close in each end", async () => {
    const body = await bodyOf("dialog");
    expect([...body.matchAll(/data-slot="([^"]*)"/g)].map((match) => match[1])).toEqual([
      // The band's purpose line, which links each alternative the catalog rules for.
      "link",
      "link",
      "dialog-trigger",
      "dialog",
      "dialog-header",
      "dialog-title",
      "dialog-close",
      "dialog-content",
      "dialog-footer",
      "dialog-close",
      // The open, non-modal one: no trigger, because it is already showing.
      "dialog",
      "dialog-header",
      "dialog-title",
      "dialog-content",
      "dialog-footer",
      "dialog-close",
      // The alert dialog: named by its title, described by its description, and dismissed only by a button or Escape.
      "dialog-trigger",
      "dialog",
      "dialog-header",
      "dialog-title",
      "dialog-content",
      "dialog-description",
      "dialog-footer",
      "dialog-close",
      "dialog-close",
    ]);
  });

  it("renders the second dialog open and non-modal, closing through the cancelable command", async () => {
    const body = await bodyOf("dialog");
    const dialogs = [...body.matchAll(/<dialog[^>]*>/g)].map((match) => match[0]);
    expect(dialogs.map((tag) => /\sopen(?=[\s>])/.test(tag))).toEqual([false, true, false]);
    expect([...body.matchAll(/command="([^"]*)"/g)].map((match) => match[1])).toEqual([
      "show-modal",
      "close",
      "close",
      "request-close",
      "show-modal",
      "close",
      "close",
    ]);
  });

  it("leaves the non-modal dialog's positioning to the stylesheet", async () => {
    const body = await bodyOf("dialog");
    const open = [...body.matchAll(/<dialog[^>]*>/g)].map((match) => match[0]).find((tag) => /\sopen(?=[\s>])/.test(tag)) ?? "";
    expect((open.match(/\sclass="([^"]*)"/)?.[1] ?? "").split(" ")).toEqual([
      "rounded-box",
      "border-field",
      "border-border",
      "bg-popover",
      "text-popover-foreground",
      "shadow-lg",
      "max-w-sm",
    ]);
  });

  it("demonstrates each popover axis, holding the default on the axis it is not varying", async () => {
    const body = await bodyOf("popover");
    expect(axesOf(body, "popover-content")).toEqual([
      ["bottom", "start"],
      ["top", "start"],
      ["bottom", "center"],
      ["bottom", "end"],
    ]);
  });

  it("demonstrates each tooltip side, centering the alignment unless it is the axis varied", async () => {
    const body = await bodyOf("tooltip");
    expect(axesOf(body, "tooltip-content")).toEqual([
      ["top", "center"],
      ["bottom", "start"],
      ["right", "center"],
      ["left", "end"],
      ["top", "center"],
    ]);
  });

  it("gives every carousel slide the scroll margin its dot's fragment jump lands on", async () => {
    const body = await bodyOf("carousel");
    expect(findTags(body, 'data-slot="carousel-item"').map((tag) => [readAttribute(tag, "id"), readAttribute(tag, "class")])).toEqual([
      ["show-carousel-1", "w-full shrink-0 snap-start scroll-mt-36"],
      ["show-carousel-2", "w-full shrink-0 snap-start scroll-mt-36"],
      ["show-carousel-3", "w-full shrink-0 snap-start scroll-mt-36"],
      ["show-carousel-center-1", "w-full shrink-0 snap-center scroll-mt-36"],
      ["show-carousel-center-2", "w-full shrink-0 snap-center scroll-mt-36"],
      ["show-carousel-center-3", "w-full shrink-0 snap-center scroll-mt-36"],
    ]);
  });

  it("renders one toast container per position, every one without the scope that would announce it", async () => {
    const body = await bodyOf("toast");
    const containers = findTags(body, 'data-slot="toast-container"');
    expect(containers.map((tag) => readAttribute(tag, "data-position"))).toEqual([
      "top-left",
      "top-center",
      "top-right",
      "bottom-left",
      "bottom-center",
      "bottom-right",
    ]);
    expect(containers.map((tag) => readAttributes(tag)["data-scope"])).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
  });

  it("serializes the cycling toast's duration into data-island-state as Flash ships it, leaving the dismiss-only toast an empty state", async () => {
    const body = await bodyOf("toast");
    const flash = await render(<Flash messages={[{ type: "success", text: "Saved" }]} />);
    const islandStates = (html: string) => [...html.matchAll(/data-island-state="[^"]*"/g)].map((match) => match[0]);

    expect(islandStates(flash)).toHaveLength(1);
    expect(islandStates(body)).toEqual(['data-island-state="{}"', ...islandStates(flash)]);
  });

  it("gives the bottom-right box the cycle scope, and gives no other box one", async () => {
    const body = await bodyOf("toast");
    expect([...body.matchAll(/data-scope="show-[a-z-]*"/g)].map((match) => match[0])).toEqual([`data-scope="${TOAST_CYCLE_SCOPE}"`]);
    expect(body.indexOf(`data-scope="${TOAST_CYCLE_SCOPE}"`)).toBeLessThan(body.indexOf('data-position="bottom-right"'));
  });

  it("gives each of the six boxes a different tone, in position order", async () => {
    const body = await bodyOf("toast");
    // The first six only: the tone × appearance matrix below the grid emits its own toasts.
    expect(
      findTags(body, 'data-slot="toast"')
        .slice(0, 6)
        .map((tag) => readAttribute(tag, "data-tone")),
    ).toEqual(["neutral", "success", "warning", "destructive", "info", "neutral"]);
  });

  it("opens no live region on any page, leaving them to the layout's Announcer", async () => {
    for (const which of PAGE_ORDER) {
      const out = await page(which);
      expect({ page: which, live: [...out.matchAll(/aria-live="(?!off")[^"]*"|role="(?:alert|status|log)"/g)].map((match) => match[0]) }).toEqual({
        page: which,
        live: [],
      });
    }
  });

  it("gives every navigation landmark on every page a label, and no two the same", async () => {
    for (const which of PAGE_ORDER) {
      const labels = [...(await page(which)).matchAll(/<nav\b[^>]*>/g)].map((match) => readAttributes(match[0])["aria-label"]);
      expect(labels.filter((label) => label === undefined)).toEqual([]);
      expect(new Set(labels).size).toBe(labels.length);
      expect(labels).toContain("Showcase pages");
      expect(labels).toContain("On this page");
    }

    expect([...(await page("chrome")).matchAll(/<nav\b[^>]*>/g)].map((match) => readAttribute(match[0], "aria-label")).sort()).toEqual([
      "Demo dock",
      "Demo dock (admin)",
      "Demo navigation",
      "Demo navigation (bottom)",
      "Demo navigation (drawer)",
      "Demo navigation (rail)",
      "Demo navigation (right)",
      "On this page",
      "Showcase pages",
    ]);
  });

  it("groups the select options under both labeled optgroups", async () => {
    const body = await bodyOf("select");
    expect([...body.matchAll(/<optgroup[^>]*>/g)].map((match) => match[0])).toEqual([
      '<optgroup data-slot="select-optgroup" label="Metric">',
      '<optgroup data-slot="select-optgroup" label="Imperial">',
    ]);
  });

  it("shows every tone exactly once in the order TONES declares, then again across the appearance matrix", async () => {
    const chips = badgeChips(await bodyOf("badge"));
    const toneChips = chips.filter((chip) => (TONES as readonly string[]).includes(chip.label.toLowerCase()));
    expect(toneChips.slice(0, TONES.length).map((chip) => readAttribute(chip.tag, "data-tone"))).toEqual([...TONES]);
    expect(toneChips.slice(TONES.length).map((chip) => [readAttribute(chip.tag, "data-tone"), readAttribute(chip.tag, "data-appearance")])).toEqual(
      TONES.flatMap((tone) => ["solid", "soft", "outline"].map((appearance) => [tone, appearance])),
    );
  });

  it("shows the outline appearance and the small size as chips of their own beside the tone row", async () => {
    const chips = badgeChips(await bodyOf("badge"));
    const extras = chips.filter((chip) => !(TONES as readonly string[]).includes(chip.label.toLowerCase()));
    expect(extras.map((chip) => [chip.label, readAttribute(chip.tag, "data-tone"), readAttribute(chip.tag, "data-appearance")])).toEqual([
      ["Small", "neutral", "soft"],
      ["Outline", "neutral", "outline"],
    ]);
    expect(extras.map((chip) => readAttribute(chip.tag, "class").includes("px-2 py-px text-[0.6875rem]"))).toEqual([true, false]);
  });

  it("carries every non-default shape across all three sizes, and the destructive tone through the matrix and each state", async () => {
    const body = await bodyOf("button");
    const classes = [...body.matchAll(/<button[^>]*>/g)].map((match) => readClasses(match[0]));
    const having = (...tokens: string[]) => classes.filter((list) => tokens.every((token) => list.includes(token))).length;
    expect({
      // Five appearances in the tone matrix, plus resting, disabled and loading in the state grid.
      destructive: having("[--tone:var(--color-destructive)]"),
      iconSm: having("rounded-field", "w-control-sm", "px-0"),
      iconMd: having("rounded-field", "w-control-md", "px-0"),
      iconLg: having("rounded-field", "w-control-lg", "px-0"),
      square: having("aspect-square", "w-full", "p-0"),
      circleSm: having("rounded-selector", "w-control-sm", "px-0"),
      circleMd: having("rounded-selector", "w-control-md", "px-0"),
      circleLg: having("rounded-selector", "w-control-lg", "px-0"),
    }).toEqual({ destructive: 8, iconSm: 1, iconMd: 1, iconLg: 1, square: 3, circleSm: 1, circleMd: 1, circleLg: 1 });
  });

  it("shows a resting, a disabled and a loading button for primary, neutral and destructive alike", async () => {
    const body = await bodyOf("button");
    const tags = [...body.matchAll(/<button[^>]*>/g)].map((match) => match[0]);
    const toneOf = (tag: string) => readAttribute(tag, "class").match(/\[--tone:var\(--color-([a-z]+)\)\]/)?.[1] ?? null;
    // The state grid is the section's last band: three tones by resting, disabled, loading.
    expect(tags.slice(-9).map((tag) => [toneOf(tag), /\sdisabled[\s>]/.test(tag), readAttributes(tag)["aria-busy"]])).toEqual([
      ["primary", false, undefined],
      ["foreground", false, undefined],
      ["destructive", false, undefined],
      ["primary", true, undefined],
      ["foreground", true, undefined],
      ["destructive", true, undefined],
      ["primary", false, "true"],
      ["foreground", false, "true"],
      ["destructive", false, "true"],
    ]);
  });

  it("gives every button with no text an accessible name from aria-label", async () => {
    const body = await bodyOf("button");
    const unnamed = [...body.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)]
      .filter((match) => (match[2] ?? "").replace(/<[^>]*>/g, "").trim() === "")
      .map((match) => readAttribute(`<button${match[1]}>`, "aria-label"));
    expect(unnamed).toEqual(["icon sm", "icon md", "icon lg", "square sm", "square md", "square lg", "circle sm", "circle md", "circle lg"]);
  });

  it("wraps every shaped button in the width-bearing parent its own size names, which `aspect-square` reads from", async () => {
    const body = await bodyOf("button");
    expect([...body.matchAll(/<div class="(w-control-[a-z]+)"><button[^>]*aria-label="([^"]*)"/g)].map((match) => [match[1], match[2]])).toEqual([
      ["w-control-sm", "icon sm"],
      ["w-control-md", "icon md"],
      ["w-control-lg", "icon lg"],
      ["w-control-sm", "square sm"],
      ["w-control-md", "square md"],
      ["w-control-lg", "square lg"],
      ["w-control-sm", "circle sm"],
      ["w-control-md", "circle md"],
      ["w-control-lg", "circle lg"],
    ]);
  });

  it("places the card action in the header grid, after the title and description", async () => {
    const body = await bodyOf("card");
    const action = findTags(body, 'data-slot="card-action"');
    expect(action).toEqual(['<div data-slot="card-action" class="col-start-2 row-span-2 row-start-1 self-start justify-self-end">']);

    const header = findElement(body, "div", 'data-slot="card-header"');
    expect([...header.matchAll(/data-slot="([^"]*)"/g)].map((match) => match[1])).toEqual([
      "card-header",
      "card-title",
      "card-description",
      "card-action",
      "button",
      "icon",
    ]);
  });

  it("serves the one avatar image from the showcase's own route, with a descriptive alt", async () => {
    const body = await bodyOf("avatar");
    const images = [...body.matchAll(/<img[^>]*>/g)].map((match) => match[0]);
    expect(images).toEqual([
      '<img data-slot="avatar-image" class="aspect-square size-full object-cover" alt="Ada Lovelace" src="/showcase/ui/api/avatar">',
    ]);
  });

  it("shows four horizontal progress bars and two vertical ones, each sized on its own axis", async () => {
    const body = await bodyOf("progress");
    const bars = findTags(body, 'data-slot="progress"');
    const horizontal = "h-2 w-full appearance-none rounded-selector bg-border";
    const vertical = "h-full w-2 [direction:rtl] [writing-mode:vertical-lr] appearance-none rounded-selector bg-border";
    expect(bars.map((tag) => readAttribute(tag, "class"))).toEqual([horizontal, horizontal, horizontal, horizontal, vertical, vertical]);
    expect(bars.map((tag) => readAttribute(tag, "aria-label"))).toEqual([
      "Horizontal, 0%",
      "Horizontal, 33%",
      "Horizontal, 66%",
      "Horizontal, 100%",
      "Vertical, 25%",
      "Vertical, 75%",
    ]);
  });

  it("renders both separator orientations, the vertical one stretching to its flex row", async () => {
    const body = await bodyOf("separator");
    const rules = [...body.matchAll(/<hr[^>]*>/g)].map((match) => match[0]);
    expect(rules.map((tag) => readAttribute(tag, "aria-orientation"))).toEqual(["horizontal", "vertical"]);
    expect(rules[1]).toBe('<hr data-slot="separator" aria-orientation="vertical" class="h-auto w-px self-stretch border-0 bg-border">');
  });

  it("lays the horizontal scroll area's content out as one non-wrapping row", async () => {
    const body = await bodyOf("scroll-area");
    const viewports = findTags(body, 'data-slot="scroll-area-viewport"');
    expect(viewports.map((tag) => readAttribute(tag, "aria-label"))).toEqual(["Vertical sample rows", "Horizontal sample rows"]);

    const horizontal = findElement(body, "section", 'aria-label="Horizontal sample rows"');
    expect([...horizontal.matchAll(/<div class="([^"]*)">/g)].map((match) => match[1])).toEqual(["flex w-max gap-2"]);
  });

  it("renders both tabs orientations, each widget selecting exactly one of its own tabs", async () => {
    const body = await bodyOf("tabs");
    const roots = findTags(body, 'data-slot="tabs"');
    expect(roots.map((tag) => readAttribute(tag, "data-orientation"))).toEqual(["horizontal", "vertical"]);
    expect(findTags(body, 'data-slot="tabs-list"').map((tag) => readAttribute(tag, "aria-orientation"))).toEqual(["horizontal", "vertical"]);

    const panelIds = findTags(body, 'data-slot="tabs-content"').map((tag) => readAttribute(tag, "id"));
    expect(panelIds).toEqual(["show-tab-a", "show-tab-b", "show-tab-c", "show-tab-d", "show-vtab-a", "show-vtab-b"]);
    expect(new Set(panelIds).size).toBe(panelIds.length);

    expect(
      ["horizontal", "vertical"].map(
        (orientation) => (findElement(body, "div", `data-orientation="${orientation}"`).match(/aria-selected="true"/g) ?? []).length,
      ),
    ).toEqual([1, 1]);
  });

  it("renders both orientations, both selection types, and a disabled group", async () => {
    const body = await bodyOf("toggle-group");
    const groups = findTags(body, 'data-slot="toggle-group"');

    expect(groups.map((tag) => readAttribute(tag, "data-orientation"))).toEqual([
      "horizontal",
      "horizontal",
      "horizontal",
      "vertical",
      "horizontal",
    ]);
    expect(groups.filter((tag) => tag.includes("data-multiple"))).toHaveLength(1);

    const inputs = [...body.matchAll(/<input[^>]*>/g)].map((match) => match[0]);
    expect(inputs.map((tag) => [readAttribute(tag, "name"), readAttribute(tag, "type")])).toEqual([
      ["projection", "radio"],
      ["projection", "radio"],
      ["align", "radio"],
      ["align", "radio"],
      ["align", "radio"],
      ["overlay", "checkbox"],
      ["overlay", "checkbox"],
      ["overlay", "checkbox"],
      ["snap", "radio"],
      ["snap", "radio"],
      ["snap", "radio"],
      ["disabled-sample", "radio"],
      ["disabled-sample", "radio"],
    ]);
    expect(inputs.filter((tag) => readAttributes(tag).disabled === "")).toEqual([
      '<input data-slot="toggle-group-input" type="radio" name="disabled-sample" value="on" class="sr-only" checked disabled title="On">',
      '<input data-slot="toggle-group-input" type="radio" name="disabled-sample" value="off" class="sr-only" disabled title="Off">',
    ]);
  });

  it("gives each choice group both orientations, its own field name and unique control ids", async () => {
    for (const section of ["radio-group", "checkbox-group"] as const) {
      const body = await bodyOf(section);
      expect(findTags(body, `data-slot="${section}"`).map((tag) => readAttribute(tag, "data-orientation"))).toEqual(["horizontal", "vertical"]);

      const inputs = [...body.matchAll(/<input[^>]*>/g)].map((match) => match[0]);
      expect(new Set(inputs.map((tag) => readAttribute(tag, "name"))).size).toBe(2);
      const ids = inputs.map((tag) => readAttribute(tag, "id"));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("stacks the vertical toolbar and turns its separator across the stack", async () => {
    const body = await bodyOf("toolbar");
    const roots = findTags(body, 'data-slot="toolbar"');
    expect(roots.map((tag) => readAttribute(tag, "data-orientation"))).toEqual(["horizontal", "vertical"]);
    expect(readAttribute(roots[1] ?? "", "class")).toBe("flex items-center gap-1 flex-col");

    const vertical = findElement(body, "div", 'aria-label="Formatting (vertical)"');
    expect(findTags(vertical, 'data-slot="toolbar-separator"').map((tag) => readAttribute(tag, "aria-orientation"))).toEqual(["horizontal"]);
  });

  it("renders the one asChild toolbar item as an anchor that stays a roving tab stop", async () => {
    const body = await bodyOf("toolbar");
    const items = findTags(body, 'data-slot="toolbar-button"');
    expect(items.map((tag) => tag.match(/^<([a-z]+)/)?.[1])).toEqual(["button", "button", "button", "a", "button", "button"]);

    const anchor = items[3] ?? "";
    expect(readAttribute(anchor, "href")).toBe("#toolbar");
    expect(readAttributes(anchor)["data-toolbar-item"]).toBe("");
    expect(readAttributes(anchor).type).toBeUndefined();
  });

  it("renders the one asChild tooltip trigger as an anchor described by its own tooltip", async () => {
    const body = await bodyOf("tooltip");
    const triggers = findTags(body, "data-slot").filter((tag) =>
      ["tooltip-trigger", "link tooltip-trigger"].includes(readAttribute(tag, "data-slot")),
    );
    expect(triggers.map((tag) => tag.match(/^<([a-z]+)/)?.[1])).toEqual(["button", "button", "button", "button", "a"]);

    const anchor = triggers[4] ?? "";
    expect(readAttribute(anchor, "href")).toBe("#tooltip");
    expect(readAttributes(anchor).type).toBeUndefined();
    const contentIds = findTags(body, 'data-slot="tooltip-content"').map((tag) => readAttribute(tag, "id"));
    expect(contentIds).toEqual(["show-tooltip-save", "show-tooltip-bottom", "show-tooltip-right", "show-tooltip-left", "show-tooltip-link"]);
    expect(readAttribute(anchor, "aria-describedby")).toBe(contentIds[4]);
  });

  it("gives no catalog section an id a third-party script publishes on window", () => {
    // The DOM exposes every `id` as a window property, so `id="turnstile"` answers Cloudflare's
    // `window.turnstile` truthiness check with an element and its `api.js` reports a double load.
    const reserved = new Set(["turnstile"]);
    expect(SECTIONS.map((section) => section.id).filter((id) => reserved.has(id))).toEqual([]);
  });
});

const OVERLAY_SECTIONS = ["dialog", "drawer", "popover", "menu", "tooltip"] as const;
const INVOKER_SLOTS = ["dialog-trigger", "dialog-close", "drawer-trigger", "drawer-close", "popover-trigger", "menu-trigger", "tooltip-trigger"];
const HAND_STYLED = ["rounded-md", "border-border", "border-input", "py-1.5", "text-muted-foreground"];

describe("the overlay demos compose forge's own invokers", () => {
  it("renders no trigger or close with a hand-styled class token", async () => {
    const bodies = await Promise.all(OVERLAY_SECTIONS.map((id) => bodyOf(id)));
    const invokers = bodies.flatMap((body) => INVOKER_SLOTS.flatMap((slot) => findTags(body, `data-slot="${slot}"`)));
    expect(invokers.length).toBe(28);
    expect(invokers.filter((tag) => readClasses(tag).some((token) => HAND_STYLED.includes(token)))).toEqual([]);
  });

  it("lends the asChild tooltip trigger to forge's Link rather than a hand-styled anchor", async () => {
    const anchor = findTag(await bodyOf("tooltip"), 'href="#tooltip"');
    expect(readAttributes(anchor)).toEqual({
      "data-slot": "link tooltip-trigger",
      "data-tone": "primary",
      "data-decoration": "underline",
      href: "#tooltip",
      "aria-describedby": "show-tooltip-link",
    });
  });

  it("states type='multiple' once on the ToggleGroup root, which every item inherits as a checkbox", async () => {
    const source = readFileSync(new URL("../../../src/showcase/views/components.tsx", import.meta.url), "utf-8");
    expect(source.match(/<ToggleGroup\.Item[^>]*\btype=/g)).toBeNull();

    const group = findElement(await bodyOf("toggle-group"), "fieldset", 'aria-label="Overlays"');
    expect(readAttributes(group)).toEqual({
      "aria-label": "Overlays",
      "data-slot": "toggle-group",
      "data-scope": "toggle-group",
      "data-multiple": "",
      "data-orientation": "horizontal",
    });
    expect(findTags(group, 'data-slot="toggle-group-input"').map((tag) => readAttribute(tag, "type"))).toEqual([
      "checkbox",
      "checkbox",
      "checkbox",
    ]);
  });
});

describe("the UI-feature demos", () => {
  it("renders an alert dialog described by its own Description, which only a close request dismisses", async () => {
    const body = await bodyOf("dialog");
    expect(readAttributes(body, 'id="show-dialog-alert"')).toEqual({
      id: "show-dialog-alert",
      "data-slot": "dialog",
      role: "alertdialog",
      "aria-labelledby": "show-dialog-alert-title",
      "aria-describedby": "show-dialog-alert-description",
      closedby: "closerequest",
    });
    expect(findElement(body, "p", 'id="show-dialog-alert-description"')).toBe(
      '<p data-slot="dialog-description" id="show-dialog-alert-description" class="text-sm text-muted-foreground">Every page and upload in it is deleted with it. A click on the backdrop does not close this dialog.</p>',
    );
  });

  it("renders an alert drawer, described by its Drawer.Description", async () => {
    const body = await bodyOf("drawer");
    expect(readAttributes(body, 'id="show-drawer-alert"')).toEqual({
      id: "show-drawer-alert",
      "data-slot": "drawer",
      role: "alertdialog",
      "aria-labelledby": "show-drawer-alert-title",
      "aria-describedby": "show-drawer-alert-description",
      closedby: "closerequest",
      "data-side": "bottom",
    });
    expect(findElement(body, "p", 'id="show-drawer-alert-description"')).toBe(
      '<p data-slot="drawer-description" id="show-drawer-alert-description" class="text-sm text-muted-foreground">The draft has not been saved. Discarding it cannot be undone.</p>',
    );
  });

  it("pairs a disabled tab with a Tabs.Content disabled, hidden outright rather than until found", async () => {
    const body = await bodyOf("tabs");
    expect(readAttributes(body, 'id="show-tab-d"')).toEqual({
      id: "show-tab-d",
      role: "tabpanel",
      "data-slot": "tabs-content",
      tabindex: "-1",
      "aria-labelledby": "show-tab-d-tab",
      hidden: "",
    });
    expect(readAttributes(body, 'id="show-tab-d-tab"')).toEqual({
      role: "tab",
      "data-slot": "tab",
      "aria-selected": "false",
      "aria-controls": "show-tab-d",
      "aria-disabled": "true",
      "data-disabled": "",
      id: "show-tab-d-tab",
    });
  });

  it("paints each resolveToneSurfaceClasses cell with the tone recipe and no hover feedback", async () => {
    const body = await bodyOf("tone-surface");
    expect(readClasses(body, 'class="[--tone-fg:var(--color-success-foreground)]')).toEqual([
      "[--tone-fg:var(--color-success-foreground)]",
      "[--tone-soft-border:var(--color-status-success-border)]",
      "[--tone-soft-fg:var(--color-status-success-subtle-foreground)]",
      "[--tone-soft:var(--color-status-success-subtle)]",
      "[--tone-text:var(--color-success-text)]",
      "[--tone:var(--color-success)]",
      "border-transparent",
      "bg-(--tone)",
      "text-(--tone-fg)",
      "[--focus-ring:var(--tone-fg)]",
      "rounded-box",
      "border-field",
      "px-3",
      "py-2",
      "text-sm",
    ]);
    expect(body.match(/hover:/g)).toBeNull();
    expect(body.match(/<div class="\[--tone-fg:/g)?.length).toBe(TONES.length * 3);
  });

  it("hands the messages a redirect left to the page's one FlashContainer", async () => {
    const out = await render(
      <ShowcaseContent data={{ turnstile: TURNSTILE_DEMO_DEFAULTS, flash: [{ type: "success", text: "Saved." }] }} page='htmx' />,
    );
    const container = findElement(out, "section", 'id="flash-container"');
    expect(readAttributes(container, 'data-slot="toast"')).toEqual({
      "data-slot": "toast",
      "data-tone": "success",
      "data-appearance": "soft",
      "data-scope": "toast",
      "data-island-state": "{&quot;duration&quot;:5000}",
    });
    expect(findElement(container, "div", 'data-slot="toast-description"')).toBe('<div data-slot="toast-description" class="text-sm">Saved.</div>');
  });
});

describe("the share and print demos", () => {
  it("draws the sample URL as one labeled QR image on the catalog page, with no client scope", async () => {
    const body = await bodyOf("qr-code");
    expect(pageOf("qr-code")).toBe("index");
    expect(findTags(body, 'data-slot="qr-code"').map((tag) => readAttributes(tag))).toEqual([
      { "data-slot": "qr-code", role: "img", "aria-label": "QR code for https://example.com/showcase/ui", viewBox: "0 0 37 37" },
    ]);
    expect(findElements(body, "path").length).toBe(1);
    expect(findTags(body, "data-scope")).toEqual([]);
  });

  it("copies the shown sample from both buttons, the second speaking its own outcome", async () => {
    const body = await bodyOf("copy-button");
    expect(pageOf("copy-button")).toBe("interactive");
    expect(readInnerMarkup(findElement(body, "code", 'class="self-center'))).toBe("bun add @y-core/forge");
    expect(findTags(body, 'data-slot="copy-button"').map((tag) => readAttributes(tag))).toEqual(
      [LABEL_DEFAULTS.copyButtonCopied, "Command copied"].map((copied) => ({
        type: "button",
        "data-slot": "copy-button",
        "data-scope": "copy-button",
        "data-copy-value": "bun add @y-core/forge",
        "data-copy-copied": copied,
        "data-copy-failed": LABEL_DEFAULTS.copyButtonFailed,
        "data-on-click": "copy",
      })),
    );
    expect(findElements(body, "button").map((button) => readInnerMarkup(button))).toEqual([LABEL_DEFAULTS.copyButton, "Copy command"]);
  });

  it("saves the sample as one plain-text file under its own name", async () => {
    const body = await bodyOf("download-button");
    expect(pageOf("download-button")).toBe("interactive");
    expect(findTags(body, 'data-slot="download-button"').map((tag) => readAttributes(tag))).toEqual([
      {
        type: "button",
        "data-slot": "download-button",
        "data-scope": "download-button",
        "data-download-value": "Saved by DownloadButton from a blob: URL, with no server round trip.\n",
        "data-download-filename": "showcase-sample.txt",
        "data-download-type": "text/plain;charset=utf-8",
        "data-download-started": LABEL_DEFAULTS.downloadButtonStarted,
        "data-download-failed": LABEL_DEFAULTS.downloadButtonFailed,
        "data-on-click": "download",
      },
    ]);
  });

  it("renders one print button, wired to the print scope", async () => {
    const body = await bodyOf("print-button");
    expect(pageOf("print-button")).toBe("interactive");
    expect(findTags(body, 'data-slot="print-button"').map((tag) => readAttributes(tag))).toEqual([
      { type: "button", "data-slot": "print-button", "data-scope": "print-button", "data-on-click": "print" },
    ]);
  });
});
