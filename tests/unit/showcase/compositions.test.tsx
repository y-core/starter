/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { readAttribute, readAttributeValues, findElement, findElements, readInnerMarkup, render, findTag, findTags } from "@y-core/forge/testing";

import { CollectionSurface, CompositionsSection, FeedbackSurface, SettingsSurface } from "../../../src/showcase/views/compositions";

function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

const SKELETON_ROW = [
  '<div data-slot="skeleton" aria-hidden="true" class="rounded-field bg-muted motion-safe:animate-pulse h-4 w-3/4">',
  '<div data-slot="skeleton" aria-hidden="true" class="rounded-field bg-muted motion-safe:animate-pulse h-4 w-1/2">',
];

/** Each element's closing text run — a label's or a button's name after any icon or control it wraps. */
const textsOf = (html: string, tag: string) => findElements(html, tag).map((element) => readInnerMarkup(element).replace(/^[^]*>/, ""));

const cardOf = (html: string, title: string) =>
  html.split('<div data-slot="card" ').find((chunk) => new RegExp(`<div data-slot="card-title"[^>]*>${title}</div>`).test(chunk)) ?? "";

const pinnedRows = (html: string) =>
  [...html.matchAll(/<td[^>]*>([^<>]*)<\/td><td[^>]*><span[^>]*>([^<>]*)<\/span><\/td>/g)].map(([, component, subpath]) => [component, subpath]);

describe("CompositionsSection", () => {
  it("renders the band anchor the table of contents links to", async () => {
    const out = await render(<CompositionsSection />);
    expect(findElements(out, "section").map((section) => readAttribute(section, "id"))).toEqual([
      "compositions",
      "composition-collection",
      "composition-form",
      "composition-feedback",
    ]);
  });
});

describe("CollectionSurface", () => {
  it("renders the populated rows from forge's own components", async () => {
    const out = await render(<CollectionSurface />);
    expect(pinnedRows(cardOf(out, "Populated"))).toEqual([
      ["Alert", "ui/core"],
      ["FlashOob", "ui/server"],
      ["Skeleton", "ui/core"],
      ["Spinner", "ui/core"],
      ["Toast", "ui/core"],
    ]);
  });

  it("ships a designed empty state — a line of copy and the action that fills it", async () => {
    const empty = cardOf(await render(<CollectionSurface />), "Empty");
    expect(textsOf(empty, "p")).toEqual(["No components are pinned yet. Pin one from the catalog to start the list."]);
    expect(textsOf(empty, "button")).toEqual(["Pin a component"]);
  });

  it("shows the loading state as a skeleton in the row shape, never a spinner", async () => {
    const out = await render(<CollectionSurface />);
    expect(findTags(out, 'data-slot="skeleton"')).toEqual([...Array(5)].flatMap(() => SKELETON_ROW));
    expect(findTags(out, 'data-slot="spinner"')).toEqual([]);
  });

  it("names the failure in a destructive Alert and offers the way out", async () => {
    const out = await render(<CollectionSurface />);
    expect(occurrences(out, 'data-slot="alert" data-tone="destructive" data-appearance="soft"')).toBe(1);
    expect(occurrences(out, ">Could not load the component list</div>")).toBe(1);
    expect(occurrences(out, ">Retry</button>")).toBe(1);
  });
});

describe("SettingsSurface", () => {
  it("carries exactly one primary action, with a secondary beside it", async () => {
    const out = await render(<SettingsSurface />);
    const solidPrimary = [...out.matchAll(/<button[^>]*>/g)].filter(
      (tag) => tag[0].includes("[--tone:var(--color-primary)]") && tag[0].includes("bg-(--tone) text-(--tone-fg)"),
    );
    expect(solidPrimary.length).toBe(1);
    expect(textsOf(out, "button")).toEqual(["Reset", "Save settings"]);
  });

  it("wires each validated control through FormField rather than by hand", async () => {
    const out = await render(<SettingsSurface />);
    expect(readAttributeValues(out, "for")).toEqual(["field-rows-per-page", "field-row-height"]);
    expect(findTag(out, 'id="field-rows-per-page"')).toBe(
      '<select data-slot="select" data-size="md" class="state-busy state-invalid field-chrome appearance-none pe-10 focus-ring h-control-md text-sm" name="rows-per-page" id="field-rows-per-page" aria-describedby="field-rows-per-page-description">',
    );
    expect(findTag(out, 'id="field-row-height"')).toBe(
      '<input data-slot="slider" type="range" data-size="md" class="state-disabled state-busy state-invalid w-full appearance-none rounded-full bg-transparent focus-ring cursor-pointer h-control-md text-sm max-w-xs" data-on-input="sync" name="row-height" min="32" max="64" step="4" value="40" id="field-row-height">',
    );
  });

  it("names the unvalidated settings row from the control itself", async () => {
    const out = await render(<SettingsSurface />);
    expect(findTags(out, 'data-slot="switch"')).toEqual([
      '<label data-slot="switch" data-orientation="horizontal" data-label-position="after" data-size="md" class="group/switch state-busy inline-flex min-h-control-sm w-fit items-center gap-2 state-invalid">',
    ]);
    expect(textsOf(out, "label")).toEqual(["Rows per page", "Row height", "Show subpath"]);
  });
});

describe("FeedbackSurface", () => {
  it("puts Alert and Toast side by side with the line that decides between them", async () => {
    const pair = cardOf(await render(<FeedbackSurface />), "Alert or Toast");
    expect(findTags(pair, 'data-slot="alert"')).toEqual([
      '<div data-slot="alert" data-tone="warning" data-appearance="soft" class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-warning)] [--tone-fg:var(--color-warning-foreground)] [--tone-text:var(--color-warning-text)] [--tone-soft:var(--color-status-warning-subtle)] [--tone-soft-fg:var(--color-status-warning-subtle-foreground)] [--tone-soft-border:var(--color-status-warning-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]">',
    ]);
    expect(findTags(pair, 'data-slot="toast"')).toEqual([
      '<div data-slot="toast" data-tone="success" data-appearance="soft" class="pointer-events-auto relative flex w-full items-start gap-3 rounded-box border-field py-4 ps-4 pe-4 shadow-lg [--tone:var(--color-success)] [--tone-fg:var(--color-success-foreground)] [--tone-text:var(--color-success-text)] [--tone-soft:var(--color-status-success-subtle)] [--tone-soft-fg:var(--color-status-success-subtle-foreground)] [--tone-soft-border:var(--color-status-success-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]">',
    ]);
    expect(readInnerMarkup(findElement(pair, "div", 'data-slot="card-description"'))).toBe(
      "The condition on the left is still true until someone dismisses it, so it stays. The one on the right already happened, so it announces itself and clears.",
    );
  });

  it("scopes the Spinner to the control in flight and the Skeleton to the known shape", async () => {
    const busy = cardOf(await render(<FeedbackSurface />), "Spinner or Skeleton");
    expect(findTags(busy, 'data-slot="spinner"')).toEqual(['<span data-slot="spinner" class="inline-flex items-center justify-center">']);
    expect(findTags(busy, 'data-slot="skeleton"')).toEqual([
      '<div data-slot="skeleton" aria-hidden="true" class="rounded-field bg-muted motion-safe:animate-pulse h-4 w-3/4">',
      '<div data-slot="skeleton" aria-hidden="true" class="rounded-field bg-muted motion-safe:animate-pulse h-4 w-full">',
    ]);
    expect(textsOf(busy, "button")).toEqual(["Saving…"]);
  });
});
