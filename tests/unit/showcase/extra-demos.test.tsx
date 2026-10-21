/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { render } from "@y-core/forge/testing";

import { LAZY_DEMO_LOADED, LAZY_DEMO_PENDING, LAZY_DEMO_REF, LAZY_DEMO_SCOPE } from "../../../src/showcase/model/lazy-contract";
import { TURNSTILE_DEMO_DEFAULTS } from "../../../src/showcase/model/turnstile";
import { ShowcaseContent } from "../../../src/showcase/views/components";
import type { ShowcasePage } from "../../../src/showcase/views/types";
import { sectionBodies } from "./coverage.fixture";

const page = (which: ShowcasePage) => render(<ShowcaseContent data={{ turnstile: TURNSTILE_DEMO_DEFAULTS }} page={which} />);

// Cut at the close tag: `sectionBodies` slices to the next section, so the last section on a page
// would otherwise swallow the shared FlashContainer that follows the body.
const bodyOf = async (which: ShowcasePage, id: string) => {
  const body = sectionBodies(await page(which)).get(id) ?? "";
  const end = body.indexOf("</section>");
  return end === -1 ? body : body.slice(0, end);
};

const attrOf = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;

const occurrences = (html: string, needle: string) => html.split(needle).length - 1;

describe("FlashSection", () => {
  it("points the flash trigger at the toast endpoint as an out-of-band swap", async () => {
    const body = await bodyOf("htmx", "flash");
    const trigger = [...body.matchAll(/<button[^>]*>/g)].map((match) => match[0]).find((tag) => attrOf(tag, "hx-get") !== null);
    expect(trigger).toBeDefined();
    expect([attrOf(trigger ?? "", "hx-get"), attrOf(trigger ?? "", "hx-swap")]).toEqual(["/showcase/ui/api/toast?type=info", "none"]);
  });

  it("shows every severity Flash can emit, rather than describing them in prose", async () => {
    const body = await bodyOf("htmx", "flash");
    const tones = [...body.matchAll(/data-slot="toast" data-tone="([^"]*)" data-appearance="([^"]*)"/g)].map((match) => [match[1], match[2]]);
    expect(tones).toEqual([
      ["success", "soft"],
      ["info", "soft"],
      ["warning", "soft"],
      ["destructive", "soft"],
      ["info", "soft"],
    ]);
  });

  it("adds no live region and no second container, which is the invariant that matters", async () => {
    const body = await bodyOf("htmx", "flash");
    expect([...body.matchAll(/aria-live="[^"]*"/g)].map((match) => match[0])).toEqual([]);
    expect(occurrences(body, 'data-slot="toast-container"')).toBe(0);
  });

  it("renders the out-of-band wrapper hidden, since it is an instruction and not page content", async () => {
    const body = await bodyOf("htmx", "flash");
    expect(/<div hidden><div hx-swap-oob="beforeend:#flash-container">/.test(body)).toBe(true);
  });
});

describe("LazySection", () => {
  it("stamps the lazy scope around the panel", async () => {
    const out = await page("runtime");
    const body = sectionBodies(out).get("lazy") ?? "";
    expect(body.match(new RegExp(`<div data-scope="${LAZY_DEMO_SCOPE}"[^>]*>`))?.[0]).toBe('<div data-scope="show-lazy" class="w-full space-y-3">');
    expect(occurrences(out, `data-ref="${LAZY_DEMO_REF}"`)).toBe(1);
  });

  it("renders the pending line and never the loaded line", async () => {
    const body = await bodyOf("runtime", "lazy");
    expect([occurrences(body, LAZY_DEMO_PENDING), occurrences(body, LAZY_DEMO_LOADED)]).toEqual([1, 0]);
  });
});

const ROVING_LABELS = ["Inbox", "Drafts", "Sent", "Archive", "Spam", "Trash"];

const buttonsOf = (html: string) =>
  [...html.matchAll(/(<button[^>]*>)([^<]*)<\/button>/g)].map((match) => ({ tag: match[1] ?? "", label: match[2] ?? "" }));

const hasBareAttr = (tag: string, name: string) => new RegExp(`\\s${name}(?=[\\s>])`).test(tag);

const labelsWhere = (html: string, predicate: (tag: string) => boolean) =>
  buttonsOf(html)
    .filter((button) => predicate(button.tag))
    .map((button) => button.label);

describe("RovingFocusSection", () => {
  it("stamps the roving-focus scope once, and nowhere else on the runtime page", async () => {
    const out = await page("runtime");
    const body = await bodyOf("runtime", "roving-focus");
    expect([occurrences(body, 'data-scope="show-roving-focus"'), occurrences(out, 'data-scope="show-roving-focus"')]).toEqual([1, 1]);
  });

  it("names the group as a vertical toolbar, so arrow keys are announced along the axis that moves", async () => {
    const body = await bodyOf("runtime", "roving-focus");
    const group = body.match(/<div[^>]*role="toolbar"[^>]*>/)?.[0] ?? "";
    expect([attrOf(group, "role"), attrOf(group, "aria-orientation"), attrOf(group, "aria-label")]).toEqual([
      "toolbar",
      "vertical",
      "Mail folders",
    ]);
  });

  it("renders every folder as a ring item, in order", async () => {
    const body = await bodyOf("runtime", "roving-focus");
    expect(buttonsOf(body).map((button) => button.label)).toEqual(ROVING_LABELS);
    expect(labelsWhere(body, (tag) => hasBareAttr(tag, "data-roving-item"))).toEqual(ROVING_LABELS);
  });

  it("marks exactly one initial tab stop, on Drafts", async () => {
    const body = await bodyOf("runtime", "roving-focus");
    expect(occurrences(body, "data-composite-item-active")).toBe(1);
    expect(labelsWhere(body, (tag) => hasBareAttr(tag, "data-composite-item-active"))).toEqual(["Drafts"]);
  });

  it("disables only Sent natively and only Archive through aria-disabled", async () => {
    const body = await bodyOf("runtime", "roving-focus");
    expect(labelsWhere(body, (tag) => hasBareAttr(tag, "disabled"))).toEqual(["Sent"]);
    expect(labelsWhere(body, (tag) => attrOf(tag, "aria-disabled") !== null)).toEqual(["Archive"]);
    expect(labelsWhere(body, (tag) => attrOf(tag, "aria-disabled") === "true")).toEqual(["Archive"]);
  });

  it("leaves tabindex to the controller rather than rendering one on any item", async () => {
    const body = await bodyOf("runtime", "roving-focus");
    expect(labelsWhere(body, (tag) => /\stabindex=/i.test(tag))).toEqual([]);
  });
});

describe("NavDrawerSection", () => {
  const drawerOf = async () => {
    const body = await bodyOf("runtime", "nav-drawer");
    const start = body.indexOf("<details");
    return body.slice(start, body.indexOf("</details>", start) + "</details>".length);
  };

  it("renders one closed disclosure as the drawer anchor", async () => {
    const body = await bodyOf("runtime", "nav-drawer");
    const tags = [...body.matchAll(/<details[^>]*>/g)].map((match) => match[0]);
    expect(tags.length).toBe(1);
    expect(attrOf(tags[0] ?? "", "data-ref")).toBe("nav-drawer-demo");
    expect(/\sopen(?=[\s>=])/.test(tags[0] ?? "")).toBe(false);
  });

  it("puts the summary first, then the backdrop, then the panel", async () => {
    const drawer = await drawerOf();
    const backdrop = drawer.match(/<div[^>]*data-on-click="closeDrawer"[^>]*>/)?.[0] ?? "";
    const summaryAt = drawer.indexOf("<summary");
    const backdropAt = drawer.indexOf(backdrop);
    const panelAt = drawer.indexOf('data-slot="collapsible-content"');
    expect([attrOf(backdrop, "aria-hidden"), attrOf(backdrop, "data-on-click")]).toEqual(["true", "closeDrawer"]);
    expect([summaryAt > -1, backdropAt > summaryAt, panelAt > backdropAt]).toEqual([true, true, true]);
  });

  it("gives the panel a Close button wired to the close action", async () => {
    const drawer = await drawerOf();
    const panel = drawer.slice(drawer.indexOf('data-slot="collapsible-content"'));
    expect(buttonsOf(panel).map((button) => [button.label, attrOf(button.tag, "data-on-click")])).toEqual([["Close", "closeDrawer"]]);
  });

  it("closes the drawer from every in-page link it holds", async () => {
    const drawer = await drawerOf();
    const panel = drawer.slice(drawer.indexOf('data-slot="collapsible-content"'));
    const links = [...panel.matchAll(/<a[^>]*>/g)].map((match) => [attrOf(match[0], "href"), attrOf(match[0], "data-on-click")]);
    expect(links).toEqual([
      ["#roving-focus", "closeDrawer"],
      ["#lazy", "closeDrawer"],
    ]);
  });

  it("stamps the nav-drawer scope once on the runtime page and never on the interactive page", async () => {
    const [runtime, interactive] = await Promise.all([page("runtime"), page("interactive")]);
    expect([occurrences(runtime, 'data-scope="show-nav-drawer"'), occurrences(interactive, 'data-scope="show-nav-drawer"')]).toEqual([1, 0]);
  });
});
