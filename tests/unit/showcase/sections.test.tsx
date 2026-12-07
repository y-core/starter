/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { findElements, readInnerMarkup, render, findTag } from "@y-core/forge/testing";

import { showcaseCategoryItems, showcaseSearch, showcaseTablePage } from "../../../src/showcase/model/fragments";
import {
  DependentFragment,
  DependentSection,
  PaginateFragment,
  PaginateSection,
  PreviewFragment,
  PreviewSection,
  SearchFragment,
  SearchSection,
  ToastFragment,
  ToastSection,
  ValidateFragment,
  ValidateSection,
} from "../../../src/showcase/views/sections";

const DEMO_SECTION_CLASS = 'class="scroll-mt-24 space-y-4 rounded-2xl border border-border bg-card p-6"';

describe("show fragments", () => {
  it("PreviewFragment renders the preview swap target", async () => {
    const out = await render(<PreviewFragment data={{ tone: "primary", appearance: "solid", size: "md" }} />);
    expect(findTag(out, 'id="show-preview-button"')).toBe(
      '<div id="show-preview-button" class="flex items-center justify-center rounded-box border border-border bg-muted p-8">',
    );
    expect(findElements(out, "button").map(readInnerMarkup)).toEqual(["Preview"]);
  });

  it("ValidateFragment renders the validate field target", async () => {
    const out = await render(<ValidateFragment data={{ email: "", valid: false }} />);
    expect(findTag(out, 'id="show-validate-field"')).toBe(
      '<fieldset data-slot="field" data-orientation="vertical" class="group/field flex w-full gap-3 data-[invalid]:text-destructive-text flex-col" id="show-validate-field">',
    );
  });

  it("SearchFragment renders the search results target", async () => {
    const out = await render(<SearchFragment data={showcaseSearch("")} />);
    expect(findTag(out, 'id="show-search-results"')).toBe('<ul id="show-search-results" class="grid grid-cols-2 gap-2 sm:grid-cols-3">');
  });

  it("PaginateFragment renders the paginate table target", async () => {
    const out = await render(<PaginateFragment data={showcaseTablePage(1)} />);
    expect(findTag(out, 'id="show-paginate-table"')).toBe('<div id="show-paginate-table">');
  });

  it("DependentFragment renders the dependent select target", async () => {
    const out = await render(<DependentFragment data={showcaseCategoryItems("fruit")} />);
    expect(findTag(out, 'id="show-dependent-select"')).toBe(
      '<fieldset data-slot="field" data-orientation="vertical" class="group/field flex w-full data-[invalid]:text-destructive-text flex-col gap-1.5" id="show-dependent-select">',
    );
  });

  it("ToastFragment renders an OOB flash targeting the flash container", async () => {
    const out = await render(<ToastFragment data={{ type: "success" }} />);
    expect(findTag(out)).toBe('<div hx-swap-oob="beforeend:#flash-container">');
  });
});

describe("show sections", () => {
  it("PreviewSection renders its demo section", async () => {
    const out = await render(<PreviewSection />);
    expect(findTag(out, 'id="demo-preview"')).toBe(`<section id="demo-preview" ${DEMO_SECTION_CLASS}>`);
    expect(findElements(out, "h2").map(readInnerMarkup)).toEqual(["Live Preview"]);
  });

  it("ValidateSection renders its demo section", async () => {
    const out = await render(<ValidateSection />);
    expect(findTag(out, 'id="demo-validate"')).toBe(`<section id="demo-validate" ${DEMO_SECTION_CLASS}>`);
    expect(findElements(out, "h2").map(readInnerMarkup)).toEqual(["Inline Validation"]);
  });

  it("SearchSection renders its demo section", async () => {
    const out = await render(<SearchSection />);
    expect(findTag(out, 'id="demo-search"')).toBe(`<section id="demo-search" ${DEMO_SECTION_CLASS}>`);
    expect(findElements(out, "h2").map(readInnerMarkup)).toEqual(["Live Search"]);
  });

  it("PaginateSection renders its demo section", async () => {
    const out = await render(<PaginateSection />);
    expect(findTag(out, 'id="demo-paginate"')).toBe(`<section id="demo-paginate" ${DEMO_SECTION_CLASS}>`);
    expect(findElements(out, "h2").map(readInnerMarkup)).toEqual(["Paginated Table"]);
  });

  it("DependentSection renders its demo section", async () => {
    const out = await render(<DependentSection />);
    expect(findTag(out, 'id="demo-dependent"')).toBe(`<section id="demo-dependent" ${DEMO_SECTION_CLASS}>`);
    expect(findElements(out, "h2").map(readInnerMarkup)).toEqual(["Dependent Select"]);
  });

  it("ToastSection renders its demo section", async () => {
    const out = await render(<ToastSection />);
    expect(findTag(out, 'id="demo-toast"')).toBe(`<section id="demo-toast" ${DEMO_SECTION_CLASS}>`);
    expect(findElements(out, "h2").map(readInnerMarkup)).toEqual(["Flash Toast (OOB)"]);
  });
});
