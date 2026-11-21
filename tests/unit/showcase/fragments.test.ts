import { describe, expect, it } from "bun:test";

import { v } from "@y-core/forge/validation";

import {
  DependentQuerySchema,
  PaginateQuerySchema,
  SEARCH_TERM_MAX,
  SearchQuerySchema,
  showcaseCategoryItems,
  showcaseSearch,
  showcaseTablePage,
  TABLE_PAGES,
} from "../../../src/showcase/model/fragments";

describe("showcaseSearch", () => {
  it("matches every component for an empty term", () => {
    expect(showcaseSearch("").results).toHaveLength(19);
  });

  it("matches by substring, ignoring case and surrounding space", () => {
    expect(showcaseSearch("  SE ")).toEqual({ results: ["Select", "Separator"] });
  });

  it("matches nothing for a term no name contains", () => {
    expect(showcaseSearch("zzznomatch")).toEqual({ results: [] });
  });
});

describe("showcaseTablePage", () => {
  it("answers the first page's six rows, with no previous page", () => {
    expect(showcaseTablePage(1)).toEqual({
      page: 1,
      pages: 4,
      rows: [
        { id: 1, name: "Alert", category: "Feedback" },
        { id: 2, name: "Avatar", category: "Display" },
        { id: 3, name: "Badge", category: "Display" },
        { id: 4, name: "Button", category: "Action" },
        { id: 5, name: "Card", category: "Layout" },
        { id: 6, name: "Field", category: "Form" },
      ],
      previous: null,
      next: 2,
    });
  });

  it("answers the last page's remaining row, with no next page", () => {
    expect(showcaseTablePage(TABLE_PAGES)).toEqual({
      page: 4,
      pages: 4,
      rows: [{ id: 19, name: "ToggleGroup", category: "Action" }],
      previous: 3,
      next: null,
    });
  });
});

describe("showcaseCategoryItems", () => {
  it("answers the items of the category it names", () => {
    expect(showcaseCategoryItems("grain")).toEqual({ category: "grain", items: ["Barley", "Millet", "Oats", "Quinoa", "Wheat"] });
  });
});

describe("SearchQuerySchema", () => {
  it("defaults an absent term to empty", () => {
    expect(v.parse(SearchQuerySchema, {})).toEqual({ q: "" });
  });

  it("accepts a term at the input's maximum length and refuses one past it", () => {
    expect(v.is(SearchQuerySchema, { q: "a".repeat(SEARCH_TERM_MAX) })).toBe(true);
    expect(v.is(SearchQuerySchema, { q: "a".repeat(SEARCH_TERM_MAX + 1) })).toBe(false);
  });
});

describe("PaginateQuerySchema", () => {
  it("defaults an absent page to 1 and reads a present one as a number", () => {
    expect([v.parse(PaginateQuerySchema, {}), v.parse(PaginateQuerySchema, { page: "4" })]).toEqual([{ page: 1 }, { page: 4 }]);
  });

  it("refuses a page no pager button links", () => {
    expect(["0", "5", "1.5", "abc", "", "e5"].map((page) => v.is(PaginateQuerySchema, { page }))).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });
});

describe("DependentQuerySchema", () => {
  it("defaults an absent category to fruit", () => {
    expect(v.parse(DependentQuerySchema, {})).toEqual({ category: "fruit" });
  });

  it("refuses a name the category select does not offer, including inherited object keys", () => {
    expect(["meat", "constructor", "__proto__", "toString"].map((category) => v.is(DependentQuerySchema, { category }))).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
