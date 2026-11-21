import type { Size } from "@y-core/forge/ui/contracts";
import { APPEARANCES, TONES } from "@y-core/forge/ui/contracts";
import type { FlashType } from "@y-core/forge/ui/server";
import { v } from "@y-core/forge/validation";

import type { DependentCategory, DependentData, FeedData, PaginateData, SearchData, TableRow } from "./types";

const PREVIEW_SIZES = ["sm", "md", "lg"] as const satisfies readonly Size[];

const FLASH_TYPES = ["success", "info", "warning", "error"] as const satisfies readonly FlashType[];

/** The preview fragment's query: an absent control takes the section's initial value. @public */
export const PreviewQuerySchema = v.object({
  tone: v.optional(v.picklist(TONES), "primary"),
  appearance: v.optional(v.picklist(APPEARANCES), "solid"),
  size: v.optional(v.picklist(PREVIEW_SIZES), "md"),
});

/** The inline-validation fragment's query: the address as typed, empty when absent. @public */
export const ValidateQuerySchema = v.object({ email: v.optional(v.string(), "") });

/** What the inline-validation fragment accepts as an address. @public */
export const ShowcaseEmailSchema = v.pipe(v.string(), v.email());

/** The toast fragment's query. @public */
export const ToastQuerySchema = v.object({ type: v.optional(v.picklist(FLASH_TYPES), "success") });

/** How many rows one page of the infinite list answers. @public */
export const FEED_PAGE_SIZE = 8;

/** How many pages the infinite list holds before it ends. @public */
export const FEED_PAGES = 5;

/** The topics the async dialog loads a body for. @public */
export const DIALOG_TOPICS = ["swap", "trigger", "target"] as const;

/** The items the out-of-band demo can add. @public */
export const OOB_ITEMS = ["alpha", "beta", "gamma"] as const;

/** The steps the response-headers demo pushes onto the URL. @public */
export const HEADER_STEPS = ["1", "2", "3"] as const;

/** The infinite list's query: an absent page is the first, and a page outside the list is refused. @public */
export const FeedQuerySchema = v.object({
  page: v.optional(v.pipe(v.string(), v.regex(/^\d+$/), v.transform(Number), v.integer(), v.minValue(1), v.maxValue(FEED_PAGES)), "1"),
});

/** The async dialog's query. @public */
export const DialogQuerySchema = v.object({ topic: v.optional(v.picklist(DIALOG_TOPICS), "swap") });

/** The out-of-band demo's query. @public */
export const OobQuerySchema = v.object({ item: v.optional(v.picklist(OOB_ITEMS), "alpha") });

/** The validation-errors form's query: each field as typed, empty when absent. @public */
export const ValidateFormQuerySchema = v.object({ name: v.optional(v.string(), ""), email: v.optional(v.string(), "") });

/** What the validation-errors form accepts. @public */
export const ShowcaseSignupSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(2, "Name must be at least 2 characters.")),
  email: v.pipe(v.string(), v.email("Enter a valid email address.")),
});

/** The response-headers demo's query. @public */
export const HeadersQuerySchema = v.object({ step: v.optional(v.picklist(HEADER_STEPS), "1") });

/** The longest search term the live search input accepts. @public */
export const SEARCH_TERM_MAX = 64;

/** The categories the dependent select offers. @public */
export const DEPENDENT_CATEGORIES = ["fruit", "vegetable", "grain"] as const;

const SEARCH_CORPUS = [
  "Alert",
  "Avatar",
  "Badge",
  "Button",
  "Card",
  "Field",
  "Form",
  "Icon",
  "Input",
  "Label",
  "Popover",
  "Progress",
  "Select",
  "Separator",
  "Skeleton",
  "Spinner",
  "Textarea",
  "Toast",
  "ToggleGroup",
];

const TABLE_ROWS: readonly TableRow[] = [
  { id: 1, name: "Alert", category: "Feedback" },
  { id: 2, name: "Avatar", category: "Display" },
  { id: 3, name: "Badge", category: "Display" },
  { id: 4, name: "Button", category: "Action" },
  { id: 5, name: "Card", category: "Layout" },
  { id: 6, name: "Field", category: "Form" },
  { id: 7, name: "Form", category: "Form" },
  { id: 8, name: "Icon", category: "Display" },
  { id: 9, name: "Input", category: "Form" },
  { id: 10, name: "Label", category: "Form" },
  { id: 11, name: "Popover", category: "Overlay" },
  { id: 12, name: "Progress", category: "Feedback" },
  { id: 13, name: "Select", category: "Form" },
  { id: 14, name: "Separator", category: "Layout" },
  { id: 15, name: "Skeleton", category: "Feedback" },
  { id: 16, name: "Spinner", category: "Feedback" },
  { id: 17, name: "Textarea", category: "Form" },
  { id: 18, name: "Toast", category: "Feedback" },
  { id: 19, name: "ToggleGroup", category: "Action" },
];

const TABLE_PAGE_SIZE = 6;

/** How many pages the paginated table holds. @public */
export const TABLE_PAGES = Math.ceil(TABLE_ROWS.length / TABLE_PAGE_SIZE);

const CATEGORY_ITEMS: Readonly<Record<DependentCategory, readonly string[]>> = {
  fruit: ["Apple", "Banana", "Cherry", "Mango", "Papaya"],
  vegetable: ["Broccoli", "Carrot", "Celery", "Kale", "Spinach"],
  grain: ["Barley", "Millet", "Oats", "Quinoa", "Wheat"],
};

/** The live search's query: the term as typed, empty when absent. @public */
export const SearchQuerySchema = v.object({ q: v.optional(v.pipe(v.string(), v.maxLength(SEARCH_TERM_MAX)), "") });

/** The paginated table's query: an absent page is the first, and a page outside the table is refused. @public */
export const PaginateQuerySchema = v.object({
  page: v.optional(v.pipe(v.string(), v.regex(/^\d+$/), v.transform(Number), v.integer(), v.minValue(1), v.maxValue(TABLE_PAGES)), "1"),
});

/** The dependent select's query. @public */
export const DependentQuerySchema = v.object({ category: v.optional(v.picklist(DEPENDENT_CATEGORIES), "fruit") });

/** The components whose name contains the term, ignoring case and surrounding space; every one for an empty term. @public */
export function showcaseSearch(q: string): SearchData {
  const term = q.trim().toLowerCase();
  return { results: SEARCH_CORPUS.filter((name) => name.toLowerCase().includes(term)) };
}

/** The paginated table's rows for one page, and the pages either side of it or null at an end. @public */
export function showcaseTablePage(page: number): PaginateData {
  return {
    page,
    pages: TABLE_PAGES,
    rows: TABLE_ROWS.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE),
    previous: page > 1 ? page - 1 : null,
    next: page < TABLE_PAGES ? page + 1 : null,
  };
}

/** The items the dependent select lists for one category. @public */
export function showcaseCategoryItems(category: DependentCategory): DependentData {
  return { category, items: CATEGORY_ITEMS[category] };
}

/** The infinite list's rows for one page, and the page after it or null on the last. @public */
export function showcaseFeedPage(page: number): FeedData {
  const first = (page - 1) * FEED_PAGE_SIZE + 1;
  return { page, items: Array.from({ length: FEED_PAGE_SIZE }, (_, index) => `Item ${first + index}`), next: page < FEED_PAGES ? page + 1 : null };
}
