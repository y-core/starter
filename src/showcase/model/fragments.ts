import type { Size } from "@y-core/forge/ui/contracts";
import { APPEARANCES, TONES } from "@y-core/forge/ui/contracts";
import type { FlashType } from "@y-core/forge/ui/server";
import { v } from "@y-core/forge/validation";

import type { DependentCategory, DependentData, FeedData, PaginateData, SearchData, TableRow } from "./types";

const PREVIEW_SIZES = ["sm", "md", "lg"] as const satisfies readonly Size[];

const FLASH_TYPES = ["success", "info", "warning", "error"] as const satisfies readonly FlashType[];

export const PreviewQuerySchema = v.object({
  tone: v.optional(v.picklist(TONES), "primary"),
  appearance: v.optional(v.picklist(APPEARANCES), "solid"),
  size: v.optional(v.picklist(PREVIEW_SIZES), "md"),
});

export const ValidateQuerySchema = v.object({ email: v.optional(v.string(), "") });

export const ShowcaseEmailSchema = v.pipe(v.string(), v.email());

export const ToastQuerySchema = v.object({ type: v.optional(v.picklist(FLASH_TYPES), "success") });

export const FEED_PAGE_SIZE = 8;

export const FEED_PAGES = 5;

export const DIALOG_TOPICS = ["swap", "trigger", "target"] as const;

export const OOB_ITEMS = ["alpha", "beta", "gamma"] as const;

export const HEADER_STEPS = ["1", "2", "3"] as const;

export const FeedQuerySchema = v.object({
  page: v.optional(v.pipe(v.string(), v.regex(/^\d+$/), v.transform(Number), v.integer(), v.minValue(1), v.maxValue(FEED_PAGES)), "1"),
});

export const DialogQuerySchema = v.object({ topic: v.optional(v.picklist(DIALOG_TOPICS), "swap") });

export const OobQuerySchema = v.object({ item: v.optional(v.picklist(OOB_ITEMS), "alpha") });

export const ValidateFormQuerySchema = v.object({ name: v.optional(v.string(), ""), email: v.optional(v.string(), "") });

export const ShowcaseSignupSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(2, "Name must be at least 2 characters.")),
  email: v.pipe(v.string(), v.email("Enter a valid email address.")),
});

export const HeadersQuerySchema = v.object({ step: v.optional(v.picklist(HEADER_STEPS), "1") });

export const SEARCH_TERM_MAX = 64;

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

export const tablePages = Math.ceil(TABLE_ROWS.length / TABLE_PAGE_SIZE);

const CATEGORY_ITEMS: Readonly<Record<DependentCategory, readonly string[]>> = {
  fruit: ["Apple", "Banana", "Cherry", "Mango", "Papaya"],
  vegetable: ["Broccoli", "Carrot", "Celery", "Kale", "Spinach"],
  grain: ["Barley", "Millet", "Oats", "Quinoa", "Wheat"],
};

export const SearchQuerySchema = v.object({ q: v.optional(v.pipe(v.string(), v.maxLength(SEARCH_TERM_MAX)), "") });

export const PaginateQuerySchema = v.object({
  page: v.optional(v.pipe(v.string(), v.regex(/^\d+$/), v.transform(Number), v.integer(), v.minValue(1), v.maxValue(tablePages)), "1"),
});

export const DependentQuerySchema = v.object({ category: v.optional(v.picklist(DEPENDENT_CATEGORIES), "fruit") });

export function showcaseSearch(q: string): SearchData {
  const term = q.trim().toLowerCase();
  return { results: SEARCH_CORPUS.filter((name) => name.toLowerCase().includes(term)) };
}

export function showcaseTablePage(page: number): PaginateData {
  return {
    page,
    pages: tablePages,
    rows: TABLE_ROWS.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE),
    previous: page > 1 ? page - 1 : null,
    next: page < tablePages ? page + 1 : null,
  };
}

export function showcaseCategoryItems(category: DependentCategory): DependentData {
  return { category, items: CATEGORY_ITEMS[category] };
}

export function showcaseFeedPage(page: number): FeedData {
  const first = (page - 1) * FEED_PAGE_SIZE + 1;
  return { page, items: Array.from({ length: FEED_PAGE_SIZE }, (_, index) => `Item ${first + index}`), next: page < FEED_PAGES ? page + 1 : null };
}
