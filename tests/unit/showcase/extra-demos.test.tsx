/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { readAttribute, readAttributes, findElement, findElements, readInnerMarkup, render, findTag } from "@y-core/forge/testing";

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

const occurrences = (html: string, needle: string) => html.split(needle).length - 1;

describe("FlashSection", () => {
  it("points the flash trigger at the toast endpoint as an out-of-band swap", async () => {
    const body = await bodyOf("htmx", "flash");
    const trigger = [...body.matchAll(/<button[^>]*>/g)].map((match) => match[0]).find((tag) => readAttributes(tag)["hx-get"] !== undefined);
    expect(trigger).toBeDefined();
    expect([readAttribute(trigger ?? "", "hx-get"), readAttribute(trigger ?? "", "hx-swap")]).toEqual(["/showcase/ui/api/toast?type=info", "none"]);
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

  it("posts a form to the createFlash action, so the toast below arrives after a real redirect", async () => {
    const form = findElement(await bodyOf("htmx", "flash"), "form", 'action="/showcase/ui/api/flash"');
    expect(readAttributes(form)).toEqual({ "data-slot": "form", method: "post", action: "/showcase/ui/api/flash" });
    expect(readAttributes(form, 'type="submit"')).toEqual({ type: "submit", "data-slot": "button" });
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
    expect(body.match(/<div data-scope="show-lazy"[^>]*>/)?.[0]).toBe('<div data-scope="show-lazy" class="w-full space-y-3">');
    expect(occurrences(out, 'data-ref="lazy-demo"')).toBe(1);
  });

  it("renders the pending line and never the loaded line", async () => {
    const body = await bodyOf("runtime", "lazy");
    expect([
      occurrences(body, "Not loaded yet — the module for this panel arrives when it scrolls into view."),
      occurrences(body, "Loaded — the module was fetched and evaluated on first sight of this panel."),
    ]).toEqual([1, 0]);
  });
});

const ROVING_LABELS = ["Inbox", "Drafts", "Sent", "Archive", "Spam", "Trash"];

const buttonsOf = (html: string) => findElements(html, "button").map((button) => ({ tag: findTag(button), label: readInnerMarkup(button) }));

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
    expect([readAttribute(group, "role"), readAttribute(group, "aria-orientation"), readAttribute(group, "aria-label")]).toEqual([
      "toolbar",
      "vertical",
      "Mail folders",
    ]);
  });

  it("renders every folder as a ring item, in order", async () => {
    const body = await bodyOf("runtime", "roving-focus");
    expect(buttonsOf(body).map((button) => button.label)).toEqual(ROVING_LABELS);
    expect(labelsWhere(body, (tag) => readAttributes(tag)["data-roving-item"] === "")).toEqual(ROVING_LABELS);
  });

  it("marks exactly one initial tab stop, on Drafts", async () => {
    const body = await bodyOf("runtime", "roving-focus");
    expect(occurrences(body, "data-composite-item-active")).toBe(1);
    expect(labelsWhere(body, (tag) => readAttributes(tag)["data-composite-item-active"] === "")).toEqual(["Drafts"]);
  });

  it("disables only Sent natively and only Archive through aria-disabled", async () => {
    const body = await bodyOf("runtime", "roving-focus");
    expect(labelsWhere(body, (tag) => readAttributes(tag).disabled === "")).toEqual(["Sent"]);
    expect(labelsWhere(body, (tag) => readAttributes(tag)["aria-disabled"] !== undefined)).toEqual(["Archive"]);
    expect(labelsWhere(body, (tag) => readAttribute(tag, "aria-disabled") === "true")).toEqual(["Archive"]);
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
    expect(readAttribute(tags[0] ?? "", "data-ref")).toBe("nav-drawer-demo");
    expect(/\sopen(?=[\s>=])/.test(tags[0] ?? "")).toBe(false);
  });

  it("puts the summary first, then the backdrop, then the panel", async () => {
    const drawer = await drawerOf();
    const backdrop = drawer.match(/<div[^>]*data-on-click="closeDrawer"[^>]*>/)?.[0] ?? "";
    const summaryAt = drawer.indexOf("<summary");
    const backdropAt = drawer.indexOf(backdrop);
    const panelAt = drawer.indexOf('data-slot="collapsible-content"');
    expect([readAttribute(backdrop, "aria-hidden"), readAttribute(backdrop, "data-on-click")]).toEqual(["true", "closeDrawer"]);
    expect([summaryAt > -1, backdropAt > summaryAt, panelAt > backdropAt]).toEqual([true, true, true]);
  });

  it("gives the panel a Close button wired to the close action", async () => {
    const drawer = await drawerOf();
    const panel = drawer.slice(drawer.indexOf('data-slot="collapsible-content"'));
    expect(buttonsOf(panel).map((button) => [button.label, readAttribute(button.tag, "data-on-click")])).toEqual([["Close", "closeDrawer"]]);
  });

  it("closes the drawer from every in-page link it holds", async () => {
    const drawer = await drawerOf();
    const panel = drawer.slice(drawer.indexOf('data-slot="collapsible-content"'));
    const links = [...panel.matchAll(/<a[^>]*>/g)].map((match) => [readAttribute(match[0], "href"), readAttribute(match[0], "data-on-click")]);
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

describe("AfterTransitionsSection", () => {
  it("stamps the transition scope around a fading panel, its toggle and the idle status line", async () => {
    const body = await bodyOf("runtime", "after-transitions");
    expect(readAttributes(body, 'data-scope="show-after-transitions"')).toEqual({ "data-scope": "show-after-transitions" });
    expect(findElement(body, "div", 'data-ref="transition-panel"')).toBe(
      '<div data-ref="transition-panel" class="rounded-xl border border-border p-4 text-sm text-foreground data-faded:opacity-0 motion-safe:transition-opacity motion-safe:duration-500">This panel fades over half a second.</div>',
    );
    expect(readAttributes(body, 'data-on-click="toggle-fade"')).toEqual({ type: "button", "data-slot": "button", "data-on-click": "toggle-fade" });
    expect(findElement(body, "p", 'data-ref="transition-status"')).toBe(
      '<p data-ref="transition-status" class="text-sm text-muted-foreground">Idle — press the button to fade the panel.</p>',
    );
  });
});
