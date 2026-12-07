/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { readAttribute, readAttributes, readClasses, render, findTags } from "@y-core/forge/testing";

import { TURNSTILE_DEMO_DEFAULTS } from "../../../src/showcase/model/turnstile";
import { ShowcaseContent } from "../../../src/showcase/views/components";
import { sectionBodies } from "./coverage.fixture";

const page = () => render(<ShowcaseContent data={{ turnstile: TURNSTILE_DEMO_DEFAULTS }} page='chrome' />);

const bodyOf = async (id: string) => sectionBodies(await page()).get(id) ?? "";

/** Every opening tag whose `data-slot` carries `slot` as one of its space-separated tokens. */
const slotTags = (html: string, slot: string) =>
  findTags(html, "data-slot").filter((tag) => readAttribute(tag, "data-slot").split(" ").includes(slot));

/** Each rail's own markup, cut at the next rail's id — the rails are siblings in placement order. */
function rails(body: string): Record<"rail" | "top" | "right" | "bottom", string> {
  const at = (id: string) => body.indexOf(`id="show-toolbar-${id}"`);
  const [rail, top, right, bottom] = ["rail", "top", "right", "bottom"].map(at);
  return { rail: body.slice(rail, top), top: body.slice(top, right), right: body.slice(right, bottom), bottom: body.slice(bottom) };
}

/** The action labels every rail repeats, in the order the definition declares them. */
const RAIL_LABELS = ["Fit panel to content", "Show or hide the panel", "Reset the panel"];

describe("ChromeToolbarSection", () => {
  it("renders all four placements, mirroring each rail's axis into aria-orientation", async () => {
    const body = await bodyOf("chrome-toolbar");
    expect(
      [...body.matchAll(/<[a-z]+[^>]*role="toolbar"[^>]*>/g)].map((match) => [
        readAttribute(match[0], "id"),
        readAttribute(match[0], "data-orientation"),
        readAttribute(match[0], "aria-orientation"),
      ]),
    ).toEqual([
      ["show-toolbar-rail", "vertical", "vertical"],
      ["show-toolbar-top", "horizontal", "horizontal"],
      ["show-toolbar-right", "vertical", "vertical"],
      ["show-toolbar-bottom", "horizontal", "horizontal"],
    ]);
  });

  it("labels every action button with a title and an aria-label carrying the same text", async () => {
    const tags = slotTags(await bodyOf("chrome-toolbar"), "toolbar-action");
    expect(tags.map((tag) => readAttribute(tag, "aria-label"))).toEqual([...RAIL_LABELS, ...RAIL_LABELS, ...RAIL_LABELS, ...RAIL_LABELS]);
    expect(tags.map((tag) => readAttribute(tag, "title"))).toEqual(tags.map((tag) => readAttribute(tag, "aria-label")));
  });

  it("routes the reset item through the invoker command and the others through the scope click channel", async () => {
    const tags = slotTags(await bodyOf("chrome-toolbar"), "toolbar-action");
    const routing = [
      ["fit", undefined, "fit"],
      ["toggle", undefined, "toggle"],
      ["reset", "--reset", undefined],
    ];
    expect(tags.map((tag) => readAttributes(tag)).map((attrs) => [attrs["data-ref"], attrs.command, attrs["data-on-click"]])).toEqual([
      ...routing,
      ...routing,
      ...routing,
      ...routing,
    ]);
  });

  it("points the vertical rail's reset command at the enclosing resumable scope", async () => {
    const reset = slotTags(rails(await bodyOf("chrome-toolbar")).rail, "toolbar-action").at(-1) ?? "";
    expect([readAttribute(reset, "command"), readAttribute(reset, "commandfor")]).toEqual(["--reset", "show-toolbar"]);
  });

  it("draws every separator across the rail's own axis, one declared plus one between each group", async () => {
    const { rail, top, right, bottom } = rails(await bodyOf("chrome-toolbar"));
    const orientations = (html: string) => slotTags(html, "toolbar-separator").map((tag) => readAttribute(tag, "aria-orientation"));
    expect(orientations(rail)).toEqual(["horizontal", "horizontal", "horizontal"]);
    expect(orientations(top)).toEqual(["vertical", "vertical"]);
    expect(orientations(right)).toEqual(["horizontal", "horizontal", "horizontal"]);
    expect(orientations(bottom)).toEqual(["vertical", "vertical", "vertical"]);
  });

  // A flyout opens away from its rail, so its `data-side` is the opposite of the rail's edge.
  it("gives each flyout-bearing rail an auto popover opening away from that rail's edge", async () => {
    const body = await bodyOf("chrome-toolbar");
    expect(slotTags(body, "toolbar-flyout").map((tag) => [readAttribute(tag, "popover"), readAttribute(tag, "data-side")])).toEqual([
      ["auto", "right"],
      ["auto", "left"],
      ["auto", "top"],
    ]);
  });

  it("dispatches the flyout's close through the scope and keeps it out of the roving item set", async () => {
    const title = slotTags(await bodyOf("chrome-toolbar"), "toolbar-title-action");
    const expected = ["closeOptions", "Close panel options", false];
    expect(
      title.map((tag) => [readAttribute(tag, "data-on-click"), readAttribute(tag, "aria-label"), readAttributes(tag)["data-toolbar-item"] === ""]),
    ).toEqual([expected, expected, expected]);
  });

  it("renders the slot item's badge inside each rail and exactly one panel for them to drive", async () => {
    const { rail, top, right, bottom } = rails(await bodyOf("chrome-toolbar"));
    expect([rail, top, right, bottom].map((html) => slotTags(html, "badge").length)).toEqual([1, 1, 1, 1]);
    expect([...(await bodyOf("chrome-toolbar")).matchAll(/<[a-z]+[^>]*data-ref="toolbar-panel"[^>]*>/g)].length).toBe(1);
  });
});

describe("ChromeNavbarSection", () => {
  it("renders all four placements and pins every demo bar into the page flow, not to the viewport", async () => {
    const bars = slotTags(await bodyOf("chrome-navbar"), "navbar");
    expect(bars.map((tag) => [readAttribute(tag, "id"), readClasses(tag).includes("static"), readClasses(tag).includes("sticky")])).toEqual([
      ["show-navbar-top", true, false],
      ["show-navbar-rail", true, false],
      ["show-navbar-drawer", true, false],
      ["show-navbar-bottom", true, false],
      ["show-navbar-right", true, false],
    ]);
  });

  // An unplaced bar is `top`, and an unplaced `collapsible='always'` rail is `left`.
  it("names each bar's placement in its data-side", async () => {
    const bars = slotTags(await bodyOf("chrome-navbar"), "navbar");
    expect(bars.map((tag) => [readAttribute(tag, "id"), readAttribute(tag, "data-side")])).toEqual([
      ["show-navbar-top", "top"],
      ["show-navbar-rail", "left"],
      ["show-navbar-drawer", "top"],
      ["show-navbar-bottom", "bottom"],
      ["show-navbar-right", "right"],
    ]);
  });

  it("renders navbar-group wrappers only as megamenu columns: twice per bar, once in the rail", async () => {
    const body = await bodyOf("chrome-navbar");
    expect(slotTags(body, "navbar-group")).toHaveLength(3 * 2 * 4 + 3);
    expect(slotTags(body, "navbar-megamenu")).toHaveLength(4);
  });

  // Sections, its nested More, and Catalog: each branch's collapsed twin, in every bar and the rail.
  it("renders every menu and megamenu's disclosure twin in each of the five bars", async () => {
    expect(slotTags(await bodyOf("chrome-navbar"), "navbar-disclosure")).toHaveLength(3 * 5);
  });

  it("starts the filtered Admin link hidden and leaves the unfiltered links untouched", async () => {
    const links = slotTags(await bodyOf("chrome-navbar"), "navbar-link");
    const unfiltered = (n: number) => Array.from({ length: n }, () => [undefined, false]);
    // Overview, the Sections menu's four links in its disclosure, the megamenu's five in the popover
    // and again in its disclosure, then Admin; the rail renders the disclosures only.
    const bar = [...unfiltered(1 + 4 + 5 + 5), ["admin", true]];
    const rail = [...unfiltered(1 + 4 + 5), ["admin", true]];
    expect(links.map((tag) => readAttributes(tag)).map((attrs) => [attrs["data-filter"], attrs.hidden === ""])).toEqual([
      ...bar,
      ...rail,
      ...bar,
      ...bar,
      ...bar,
    ]);
  });

  it("resolves the slot key into the caller's badge, leaving the key itself out of the markup", async () => {
    const body = await bodyOf("chrome-navbar");
    expect([...body.matchAll(/<span data-slot="badge"[^>]*>([^<]*)<\/span>/g)].map((match) => match[1])).toEqual([
      "NavSlot",
      "NavSlot",
      "NavSlot",
      "NavSlot",
      "NavSlot",
    ]);
    expect(body.includes("status")).toBe(false);
  });

  // The rail renders its menus as disclosures at every width, so it has no submenu popup to name.
  it("namespaces the submenu popup id per bar, so the two copies of one definition never collide", async () => {
    const triggers = slotTags(await bodyOf("chrome-navbar"), "menu-submenu-trigger");
    expect(triggers.map((tag) => readAttribute(tag, "commandfor"))).toEqual([
      "navbar-menu-show-navbar-top-1",
      "navbar-menu-show-navbar-drawer-1",
      "navbar-menu-show-navbar-bottom-1",
      "navbar-menu-show-navbar-right-1",
    ]);
  });

  it("offers the three filter tokens as buttons dispatching one shared scope action", async () => {
    const buttons = [...(await bodyOf("chrome-navbar")).matchAll(/<button[^>]*data-on-click="setFilters"[^>]*>/g)].map((match) => match[0]);
    expect(buttons.map((tag) => readAttributes(tag)["data-filters"])).toEqual(["", "user", "user admin"]);
  });
});
