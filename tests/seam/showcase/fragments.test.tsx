import { describe, expect, it } from "bun:test";

import { assets } from "@assets";
import { readAttributes, findElement, readInnerMarkup } from "@y-core/forge/testing";

import { SEARCH_TERM_MAX } from "../../../src/showcase/model/fragments";
import {
  SHOW_DIALOG_BODY_ID,
  SHOW_DIALOG_ID,
  SHOW_FEED_ID,
  SHOW_HEADERS_ID,
  SHOW_OOB_BADGE_ID,
  SHOW_OOB_LOG_ID,
  SHOW_VALIDATE_FORM_ID,
} from "../../../src/showcase/views/htmx-demos";
import { app } from "../app";
import { createMinimumEnv } from "../bindings";

const minimumEnv = createMinimumEnv();

const refusedField = async (res: Response) => [res.status, readInnerMarkup(findElement(await res.text(), "li"))];

const FRAGMENT_TYPE = "text/html; charset=utf-8";

// Read off the manifest rather than spelled out, because the sprite path carries a content hash.
const spritePath = assets.path("svg/sprite.svg");

const PREVIEW_NEUTRAL_OUTLINE_SM =
  '<div id="show-preview-button" class="flex items-center justify-center rounded-box border border-border bg-muted p-8"><button type="button" data-slot="button" class="state-busy state-disabled inline-flex items-center justify-center gap-2 rounded-field border-field font-medium whitespace-nowrap focus-ring motion-safe:transition-colors h-control-sm px-3 text-sm [--tone:var(--color-foreground)] [--tone-fg:var(--color-background)] [--tone-text:var(--color-foreground)] [--tone-soft:var(--color-muted)] [--tone-soft-fg:var(--color-foreground)] [--tone-soft-border:var(--color-border)] bg-transparent [--focus-ring:var(--color-ring)] border-input text-foreground hover:bg-accent hover:text-accent-foreground">Preview</button></div>';
const PREVIEW_PRIMARY_SOLID_MD =
  '<div id="show-preview-button" class="flex items-center justify-center rounded-box border border-border bg-muted p-8"><button type="button" data-slot="button" class="state-busy state-disabled inline-flex items-center justify-center gap-2 rounded-field border-field font-medium whitespace-nowrap focus-ring motion-safe:transition-colors h-control-md px-4 text-sm [--tone:var(--color-primary)] [--tone-fg:var(--color-primary-foreground)] [--tone-text:var(--color-primary-text)] [--tone-soft:var(--color-primary-soft)] [--tone-soft-fg:var(--color-primary-soft-foreground)] [--tone-soft-border:var(--color-primary-soft-border)] border-transparent bg-(--tone) text-(--tone-fg) [--focus-ring:var(--tone-fg)] hover:bg-[color-mix(in_oklab,var(--tone),var(--color-background)_12%)]">Preview</button></div>';
const VALIDATE_EMPTY =
  '<fieldset data-slot="field" data-orientation="vertical" class="group/field flex w-full gap-3 data-[invalid]:text-destructive-text flex-col" id="show-validate-field"><label data-slot="field-label" class="flex w-fit items-center gap-2 text-sm leading-snug font-medium text-foreground group-data-[disabled]/field:opacity-50" for="field-email">Email</label><input data-slot="input" data-size="md" class="state-busy state-disabled state-invalid field-chrome focus-ring h-control-md text-sm" type="email" name="email" placeholder="you@example.com" value="" hx-get="/showcase/ui/api/validate" hx-target="#show-validate-field" hx-swap="outerHTML" hx-trigger="change delay:200ms, blur" hx-sync="this:abort" id="field-email"></fieldset>';
const VALIDATE_INVALID =
  '<fieldset data-slot="field" data-invalid="" data-orientation="vertical" class="group/field flex w-full gap-3 data-[invalid]:text-destructive-text flex-col" id="show-validate-field"><label data-slot="field-label" class="flex w-fit items-center gap-2 text-sm leading-snug font-medium text-foreground group-data-[disabled]/field:opacity-50" for="field-email">Email</label><input data-slot="input" data-size="md" class="state-busy state-disabled state-invalid field-chrome focus-ring h-control-md text-sm" type="email" name="email" placeholder="you@example.com" value="not-valid" hx-get="/showcase/ui/api/validate" hx-target="#show-validate-field" hx-swap="outerHTML" hx-trigger="change delay:200ms, blur" hx-sync="this:abort" id="field-email" aria-describedby="field-email-error" aria-invalid="true"><p data-slot="field-error" class="text-sm font-normal text-destructive-text" id="field-email-error">Please enter a valid email address.</p></fieldset>';
const VALIDATE_VALID =
  '<fieldset data-slot="field" data-orientation="vertical" class="group/field flex w-full gap-3 data-[invalid]:text-destructive-text flex-col" id="show-validate-field"><label data-slot="field-label" class="flex w-fit items-center gap-2 text-sm leading-snug font-medium text-foreground group-data-[disabled]/field:opacity-50" for="field-email">Email</label><input data-slot="input" data-size="md" class="state-busy state-disabled state-invalid field-chrome focus-ring h-control-md text-sm" type="email" name="email" placeholder="you@example.com" value="user@example.com" hx-get="/showcase/ui/api/validate" hx-target="#show-validate-field" hx-swap="outerHTML" hx-trigger="change delay:200ms, blur" hx-sync="this:abort" id="field-email" aria-describedby="field-email-description"><p data-slot="field-description" class="text-sm leading-normal text-success-text" id="field-email-description">Looks good!</p></fieldset>';
const SEARCH_ALL =
  '<ul id="show-search-results" class="grid grid-cols-2 gap-2 sm:grid-cols-3"><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Alert</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Avatar</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Badge</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Button</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Card</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Field</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Form</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Icon</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Input</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Label</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Popover</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Progress</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Select</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Separator</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Skeleton</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Spinner</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Textarea</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Toast</li><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">ToggleGroup</li></ul>';
const SEARCH_BUTTON =
  '<ul id="show-search-results" class="grid grid-cols-2 gap-2 sm:grid-cols-3"><li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground">Button</li></ul>';
const SEARCH_NONE =
  '<ul id="show-search-results" class="grid grid-cols-2 gap-2 sm:grid-cols-3"><li class="col-span-3 py-4 text-center text-sm text-muted-foreground">No components match.</li></ul>';
const PAGE_1 =
  '<div id="show-paginate-table"><table class="w-full border-collapse text-sm"><thead><tr class="border-b border-border text-start text-xs font-semibold tracking-wide text-muted-foreground uppercase"><th class="py-2 ps-4 pe-4">#</th><th class="py-2 pe-4">Component</th><th class="py-2 pe-4">Category</th></tr></thead><tbody><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">1</td><td class="py-2 pe-4 font-medium text-foreground">Alert</td><td class="py-2 pe-4 text-muted-foreground">Feedback</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">2</td><td class="py-2 pe-4 font-medium text-foreground">Avatar</td><td class="py-2 pe-4 text-muted-foreground">Display</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">3</td><td class="py-2 pe-4 font-medium text-foreground">Badge</td><td class="py-2 pe-4 text-muted-foreground">Display</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">4</td><td class="py-2 pe-4 font-medium text-foreground">Button</td><td class="py-2 pe-4 text-muted-foreground">Action</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">5</td><td class="py-2 pe-4 font-medium text-foreground">Card</td><td class="py-2 pe-4 text-muted-foreground">Layout</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">6</td><td class="py-2 pe-4 font-medium text-foreground">Field</td><td class="py-2 pe-4 text-muted-foreground">Form</td></tr></tbody></table><div class="flex items-center justify-between border-t border-border px-4 py-3"><span class="text-xs text-muted-foreground">Page 1 of 4</span><div class="flex gap-2"><button type="button" data-slot="button" class="state-busy state-disabled inline-flex items-center justify-center gap-2 rounded-field border-field font-medium whitespace-nowrap focus-ring motion-safe:transition-colors h-control-sm px-3 text-sm [--tone:var(--color-foreground)] [--tone-fg:var(--color-background)] [--tone-text:var(--color-foreground)] [--tone-soft:var(--color-muted)] [--tone-soft-fg:var(--color-foreground)] [--tone-soft-border:var(--color-border)] bg-transparent [--focus-ring:var(--color-ring)] border-input text-foreground hover:bg-accent hover:text-accent-foreground" hx-get="/showcase/ui/api/paginate?page=2" hx-target="#show-paginate-table" hx-swap="outerHTML">Next</button></div></div></div>';
const PAGE_2 =
  '<div id="show-paginate-table"><table class="w-full border-collapse text-sm"><thead><tr class="border-b border-border text-start text-xs font-semibold tracking-wide text-muted-foreground uppercase"><th class="py-2 ps-4 pe-4">#</th><th class="py-2 pe-4">Component</th><th class="py-2 pe-4">Category</th></tr></thead><tbody><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">7</td><td class="py-2 pe-4 font-medium text-foreground">Form</td><td class="py-2 pe-4 text-muted-foreground">Form</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">8</td><td class="py-2 pe-4 font-medium text-foreground">Icon</td><td class="py-2 pe-4 text-muted-foreground">Display</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">9</td><td class="py-2 pe-4 font-medium text-foreground">Input</td><td class="py-2 pe-4 text-muted-foreground">Form</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">10</td><td class="py-2 pe-4 font-medium text-foreground">Label</td><td class="py-2 pe-4 text-muted-foreground">Form</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">11</td><td class="py-2 pe-4 font-medium text-foreground">Popover</td><td class="py-2 pe-4 text-muted-foreground">Overlay</td></tr><tr class="border-b border-border hover:bg-accent"><td class="py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground">12</td><td class="py-2 pe-4 font-medium text-foreground">Progress</td><td class="py-2 pe-4 text-muted-foreground">Feedback</td></tr></tbody></table><div class="flex items-center justify-between border-t border-border px-4 py-3"><span class="text-xs text-muted-foreground">Page 2 of 4</span><div class="flex gap-2"><button type="button" data-slot="button" class="state-busy state-disabled inline-flex items-center justify-center gap-2 rounded-field border-field font-medium whitespace-nowrap focus-ring motion-safe:transition-colors h-control-sm px-3 text-sm [--tone:var(--color-foreground)] [--tone-fg:var(--color-background)] [--tone-text:var(--color-foreground)] [--tone-soft:var(--color-muted)] [--tone-soft-fg:var(--color-foreground)] [--tone-soft-border:var(--color-border)] bg-transparent [--focus-ring:var(--color-ring)] border-input text-foreground hover:bg-accent hover:text-accent-foreground" hx-get="/showcase/ui/api/paginate?page=1" hx-target="#show-paginate-table" hx-swap="outerHTML">Previous</button><button type="button" data-slot="button" class="state-busy state-disabled inline-flex items-center justify-center gap-2 rounded-field border-field font-medium whitespace-nowrap focus-ring motion-safe:transition-colors h-control-sm px-3 text-sm [--tone:var(--color-foreground)] [--tone-fg:var(--color-background)] [--tone-text:var(--color-foreground)] [--tone-soft:var(--color-muted)] [--tone-soft-fg:var(--color-foreground)] [--tone-soft-border:var(--color-border)] bg-transparent [--focus-ring:var(--color-ring)] border-input text-foreground hover:bg-accent hover:text-accent-foreground" hx-get="/showcase/ui/api/paginate?page=3" hx-target="#show-paginate-table" hx-swap="outerHTML">Next</button></div></div></div>';
const DEPENDENT_FRUIT =
  '<fieldset data-slot="field" data-orientation="vertical" class="group/field flex w-full data-[invalid]:text-destructive-text flex-col gap-1.5" id="show-dependent-select"><label data-slot="field-label" class="flex w-fit items-center gap-2 text-sm leading-snug font-medium text-foreground group-data-[disabled]/field:opacity-50" for="dependent-item">Item</label><div data-slot="select-wrapper" class="group/select relative w-full state-disabled"><select data-slot="select" data-size="md" class="state-busy state-invalid field-chrome appearance-none pe-10 focus-ring h-control-md text-sm" id="dependent-item" name="item"><option data-slot="select-option" value="apple">Apple</option><option data-slot="select-option" value="banana">Banana</option><option data-slot="select-option" value="cherry">Cherry</option><option data-slot="select-option" value="mango">Mango</option><option data-slot="select-option" value="papaya">Papaya</option></select><span aria-hidden="true" data-slot="select-icon" class="pointer-events-none absolute inset-y-0 end-3 flex items-center text-muted-foreground"></span></div></fieldset>';
const DEPENDENT_VEGETABLE =
  '<fieldset data-slot="field" data-orientation="vertical" class="group/field flex w-full data-[invalid]:text-destructive-text flex-col gap-1.5" id="show-dependent-select"><label data-slot="field-label" class="flex w-fit items-center gap-2 text-sm leading-snug font-medium text-foreground group-data-[disabled]/field:opacity-50" for="dependent-item">Item</label><div data-slot="select-wrapper" class="group/select relative w-full state-disabled"><select data-slot="select" data-size="md" class="state-busy state-invalid field-chrome appearance-none pe-10 focus-ring h-control-md text-sm" id="dependent-item" name="item"><option data-slot="select-option" value="broccoli">Broccoli</option><option data-slot="select-option" value="carrot">Carrot</option><option data-slot="select-option" value="celery">Celery</option><option data-slot="select-option" value="kale">Kale</option><option data-slot="select-option" value="spinach">Spinach</option></select><span aria-hidden="true" data-slot="select-icon" class="pointer-events-none absolute inset-y-0 end-3 flex items-center text-muted-foreground"></span></div></fieldset>';
const TOAST_SUCCESS =
  '<div hx-swap-oob="beforeend:#flash-container"><div data-slot="toast" data-tone="success" data-appearance="soft" data-scope="toast" data-island-state="{&quot;duration&quot;:5000}" class="pointer-events-auto relative flex w-full items-start gap-3 rounded-box border-field py-4 ps-4 shadow-lg [--tone:var(--color-success)] [--tone-fg:var(--color-success-foreground)] [--tone-text:var(--color-success-text)] [--tone-soft:var(--color-status-success-subtle)] [--tone-soft-fg:var(--color-status-success-subtle-foreground)] [--tone-soft-border:var(--color-status-success-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)] pe-10"><div data-slot="toast-body" class="flex-1 space-y-1"><div data-slot="toast-title" class="text-sm leading-none font-semibold">Success</div><div data-slot="toast-description" class="text-sm">This is a success toast notification.</div></div><button type="button" data-slot="toast-close" aria-label="Dismiss notification" data-on-click="dismiss" class="absolute end-2 top-2 inline-flex size-8 items-center justify-center rounded-sm focus-ring hover:outline-1 hover:-outline-offset-1 hover:outline-current hover:outline-solid"><span aria-hidden="true" class="text-sm leading-none">×</span></button></div></div>';
const TOAST_ERROR =
  '<div hx-swap-oob="beforeend:#flash-container"><div data-slot="toast" data-tone="destructive" data-appearance="soft" data-scope="toast" data-island-state="{&quot;duration&quot;:5000}" class="pointer-events-auto relative flex w-full items-start gap-3 rounded-box border-field py-4 ps-4 shadow-lg [--tone:var(--color-destructive)] [--tone-fg:var(--color-destructive-foreground)] [--tone-text:var(--color-destructive-text)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft-border:var(--color-status-danger-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)] pe-10"><div data-slot="toast-body" class="flex-1 space-y-1"><div data-slot="toast-title" class="text-sm leading-none font-semibold">Error</div><div data-slot="toast-description" class="text-sm">This is a error toast notification.</div></div><button type="button" data-slot="toast-close" aria-label="Dismiss notification" data-on-click="dismiss" class="absolute end-2 top-2 inline-flex size-8 items-center justify-center rounded-sm focus-ring hover:outline-1 hover:-outline-offset-1 hover:outline-current hover:outline-solid"><span aria-hidden="true" class="text-sm leading-none">×</span></button></div></div>';

function get(path: string): Promise<Response> {
  return app.request(path, {}, minimumEnv);
}

async function bodyOf(path: string): Promise<string> {
  return (await get(path)).text();
}

function withoutIcons(html: string): { markup: string; icons: string[] } {
  // An icon's metrics belong to the generated sprite, so an icon is matched by the symbol it references.
  const icons = [...html.matchAll(/<use href="([^"]*)"><\/use>/g)].map((match) => match[1] as string);
  return { markup: html.replace(/<svg\b[^>]*>[^]*?<\/svg>/g, ""), icons };
}

describe("preview fragment", () => {
  it("answers 200 with an HTML fragment", async () => {
    const res = await get("/showcase/ui/api/preview");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(FRAGMENT_TYPE);
  });

  it("defaults tone to primary, appearance to solid and size to md", async () => {
    const [bare, explicit, other] = await Promise.all([
      bodyOf("/showcase/ui/api/preview"),
      bodyOf("/showcase/ui/api/preview?tone=primary&appearance=solid&size=md"),
      bodyOf("/showcase/ui/api/preview?tone=neutral&appearance=outline&size=sm"),
    ]);
    expect(bare).toBe(explicit);
    expect(bare).not.toBe(other);
  });

  it("renders the tone, appearance and size the query string names", async () => {
    expect(await bodyOf("/showcase/ui/api/preview?tone=neutral&appearance=outline&size=sm")).toBe(PREVIEW_NEUTRAL_OUTLINE_SM);
  });

  it("renders a primary solid medium button for a query naming no control", async () => {
    expect(await bodyOf("/showcase/ui/api/preview")).toBe(PREVIEW_PRIMARY_SOLID_MD);
  });

  it("refuses a tone no control offers with 400", async () => {
    const res = await get("/showcase/ui/api/preview?tone=chartreuse&appearance=outline&size=sm");
    expect(await refusedField(res)).toEqual([400, "tone"]);
  });

  it("refuses an empty tone with 400 rather than defaulting it", async () => {
    const res = await get("/showcase/ui/api/preview?tone=");
    expect(await refusedField(res)).toEqual([400, "tone"]);
  });

  it("refuses an appearance no control offers with 400", async () => {
    const res = await get("/showcase/ui/api/preview?tone=neutral&appearance=glossy&size=sm");
    expect(await refusedField(res)).toEqual([400, "appearance"]);
  });

  it("refuses a size the preview does not offer with 400", async () => {
    const res = await get("/showcase/ui/api/preview?tone=neutral&appearance=outline&size=xl");
    expect(await refusedField(res)).toEqual([400, "size"]);
  });
});

describe("validate fragment", () => {
  it("answers 200 with an HTML fragment", async () => {
    const res = await get("/showcase/ui/api/validate");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(FRAGMENT_TYPE);
  });

  it("defaults the email to an empty string", async () => {
    expect(await bodyOf("/showcase/ui/api/validate")).toBe(VALIDATE_EMPTY);
  });

  it("shows the error message for an invalid email", async () => {
    expect(withoutIcons(await bodyOf("/showcase/ui/api/validate?email=not-valid"))).toEqual({
      markup: VALIDATE_INVALID,
      icons: [`${spritePath}#icon-close`],
    });
  });

  it("answers an invalid email with 200, since the field error is the fragment htmx swaps in", async () => {
    const res = await get("/showcase/ui/api/validate?email=not-valid");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(FRAGMENT_TYPE);
  });

  it("shows the success message for the valid email the query string carries", async () => {
    expect(await bodyOf("/showcase/ui/api/validate?email=user%40example.com")).toBe(VALIDATE_VALID);
  });
});

describe("search fragment", () => {
  it("answers 200 with an HTML fragment", async () => {
    const res = await get("/showcase/ui/api/search");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(FRAGMENT_TYPE);
  });

  it("lists every component when no term is given", async () => {
    expect(await bodyOf("/showcase/ui/api/search")).toBe(SEARCH_ALL);
  });

  it("filters the results by the term in the query string", async () => {
    expect(await bodyOf("/showcase/ui/api/search?q=button")).toBe(SEARCH_BUTTON);
  });

  it("shows the no-match message for an unrecognized term", async () => {
    expect(await bodyOf("/showcase/ui/api/search?q=zzznomatch")).toBe(SEARCH_NONE);
  });

  it("refuses a term longer than the search input accepts with 400", async () => {
    const res = await get(`/showcase/ui/api/search?q=${"a".repeat(SEARCH_TERM_MAX + 1)}`);
    expect(await refusedField(res)).toEqual([400, "q"]);
  });
});

describe("paginate fragment", () => {
  it("answers 200 with an HTML fragment", async () => {
    const res = await get("/showcase/ui/api/paginate");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(FRAGMENT_TYPE);
  });

  it("defaults to page 1, with only a Next button", async () => {
    expect(await bodyOf("/showcase/ui/api/paginate")).toBe(PAGE_1);
  });

  it("renders the page the query string names, with both pager buttons", async () => {
    expect(await bodyOf("/showcase/ui/api/paginate?page=2")).toBe(PAGE_2);
  });

  for (const page of ["0", "5", "1.5", "abc", "", "NaN", "%20", "e5"]) {
    it(`refuses page "${page}", which no pager button links, with 400`, async () => {
      const res = await get(`/showcase/ui/api/paginate?page=${page}`);
      expect(await refusedField(res)).toEqual([400, "page"]);
    });
  }
});

describe("dependent fragment", () => {
  it("answers 200 with an HTML fragment", async () => {
    const res = await get("/showcase/ui/api/dependent");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(FRAGMENT_TYPE);
  });

  it("defaults the category to fruit", async () => {
    expect(withoutIcons(await bodyOf("/showcase/ui/api/dependent"))).toEqual({
      markup: DEPENDENT_FRUIT,
      icons: [`${spritePath}#icon-chevron-down`],
    });
  });

  it("renders the options of the category the query string names", async () => {
    expect(withoutIcons(await bodyOf("/showcase/ui/api/dependent?category=vegetable"))).toEqual({
      markup: DEPENDENT_VEGETABLE,
      icons: [`${spritePath}#icon-chevron-down`],
    });
  });

  for (const category of ["meat", "constructor", "__proto__", "toString", ""]) {
    it(`refuses category "${category}", which the category select does not offer, with 400`, async () => {
      const res = await get(`/showcase/ui/api/dependent?category=${category}`);
      expect(await refusedField(res)).toEqual([400, "category"]);
    });
  }
});

describe("toast fragment", () => {
  it("answers 200 with an HTML fragment", async () => {
    const res = await get("/showcase/ui/api/toast");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(FRAGMENT_TYPE);
  });

  it("defaults to a success toast swapped out of band into #flash-container", async () => {
    expect(await bodyOf("/showcase/ui/api/toast")).toBe(TOAST_SUCCESS);
  });

  it("renders the toast variant the query string names", async () => {
    expect(await bodyOf("/showcase/ui/api/toast?type=error")).toBe(TOAST_ERROR);
  });

  it("refuses a toast type no flash variant carries with 400", async () => {
    const res = await get("/showcase/ui/api/toast?type=celebration");
    expect(await refusedField(res)).toEqual([400, "type"]);
  });
});

const FEED_ROW = '<li class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground"';
const feedRows = (first: number, next: number | null) =>
  Array.from({ length: 8 }, (_, index) => {
    const sentinel = next !== null && index === 7;
    const hx = sentinel ? ` hx-get="/showcase/ui/api/feed?page=${next}" hx-target="#show-feed" hx-swap="beforeend" hx-trigger="revealed"` : "";
    return `${FEED_ROW}${hx}>Item ${first + index}</li>`;
  }).join("");
const FEED_END = '<li class="py-2 text-center text-sm text-muted-foreground">End of list</li>';

const DIALOG_TRIGGER =
  '<h3 class="text-sm font-semibold text-foreground">One button, two jobs</h3><p class="text-sm text-pretty text-muted-foreground">createAsyncDialogTriggerAttrs adds the hx-get and the target that load this body, and the command and ARIA popup attributes that open the modal.</p>';

const oobBody = (item: string) =>
  `<div hx-swap-oob="beforeend:#show-oob-log"><li>Added ${item}</li></div><span id="show-oob-badge" class="text-sm text-muted-foreground" hx-swap-oob="outerHTML:#show-oob-badge">Last added: ${item}</span>`;

const validationErrors = (items: readonly string[]) =>
  `<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-destructive)] [--tone-fg:var(--color-destructive-foreground)] [--tone-text:var(--color-destructive-text)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft-border:var(--color-status-danger-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="Please correct the following fields."><p>Please correct the following fields.</p><ul class="mt-2 list-disc ps-5">${items.map((item) => `<li>${item}</li>`).join("")}</ul></div>`;
const VALIDATE_FORM_PASSED =
  '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-success)] [--tone-fg:var(--color-success-foreground)] [--tone-text:var(--color-success-text)] [--tone-soft:var(--color-status-success-subtle)] [--tone-soft-fg:var(--color-status-success-subtle-foreground)] [--tone-soft-border:var(--color-status-success-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-success><p>Looks good — nothing was saved.</p></div>';

const headersBody = (rows: readonly [string, string][]) =>
  `<dl id="show-headers-result" class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">${rows
    .map(
      ([label, value]) =>
        `<dt class="font-mono text-xs text-muted-foreground">${label}</dt><dd class="font-mono text-xs break-all text-foreground">${value}</dd>`,
    )
    .join("")}</dl>`;

describe("feed fragment", () => {
  it("answers the first page with a sentinel row loading page 2, whether the page is absent or 1", async () => {
    const [bare, first] = await Promise.all([get("/showcase/ui/api/feed"), get("/showcase/ui/api/feed?page=1")]);
    expect([bare.status, bare.headers.get("content-type"), await bare.text()]).toEqual([200, FRAGMENT_TYPE, feedRows(1, 2)]);
    expect(await first.text()).toBe(feedRows(1, 2));
  });

  it("answers the last page with no sentinel and an end-of-list row", async () => {
    const res = await get("/showcase/ui/api/feed?page=5");
    expect([res.status, await res.text()]).toEqual([200, feedRows(33, null) + FEED_END]);
  });

  for (const page of ["0", "6", "1.5", "abc"]) {
    it(`refuses page ${page}, which no sentinel links, with 400`, async () => {
      const res = await get(`/showcase/ui/api/feed?page=${page}`);
      expect(await refusedField(res)).toEqual([400, "page"]);
    });
  }
});

describe("dialog fragment", () => {
  it("answers the topic's title and body", async () => {
    const res = await get("/showcase/ui/api/dialog?topic=trigger");
    expect([res.status, res.headers.get("content-type"), await res.text()]).toEqual([200, FRAGMENT_TYPE, DIALOG_TRIGGER]);
  });

  for (const topic of ["swap", "trigger", "target"]) {
    it(`answers 200 for the ${topic} topic`, async () => {
      expect((await get(`/showcase/ui/api/dialog?topic=${topic}`)).status).toBe(200);
    });
  }

  it("refuses a topic no trigger names with 400", async () => {
    const res = await get("/showcase/ui/api/dialog?topic=other");
    expect(await refusedField(res)).toEqual([400, "topic"]);
  });
});

describe("oob fragment", () => {
  for (const item of ["alpha", "beta", "gamma"]) {
    it(`answers the log row appended and the badge replaced, both out of band, for ${item}`, async () => {
      const res = await get(`/showcase/ui/api/oob?item=${item}`);
      expect([res.status, res.headers.get("content-type"), await res.text()]).toEqual([200, FRAGMENT_TYPE, oobBody(item)]);
    });
  }

  it("refuses an item no button adds with 400", async () => {
    const res = await get("/showcase/ui/api/oob?item=delta");
    expect(await refusedField(res)).toEqual([400, "item"]);
  });
});

describe("validate-form fragment", () => {
  it("answers 422 listing both messages, in field order, when both fields fail", async () => {
    const res = await get("/showcase/ui/api/validate-form?name=A&email=nope");
    expect([res.status, res.headers.get("content-type"), await res.text()]).toEqual([
      422,
      FRAGMENT_TYPE,
      validationErrors(["Name must be at least 2 characters.", "Enter a valid email address."]),
    ]);
  });

  it("answers 422 listing only the failed field's message", async () => {
    const res = await get("/showcase/ui/api/validate-form?name=Ada&email=nope");
    expect([res.status, await res.text()]).toEqual([422, validationErrors(["Enter a valid email address."])]);
  });

  it("treats absent fields as empty, which fails both", async () => {
    const res = await get("/showcase/ui/api/validate-form");
    expect([res.status, await res.text()]).toEqual([
      422,
      validationErrors(["Name must be at least 2 characters.", "Enter a valid email address."]),
    ]);
  });

  it("answers 200 with the success banner when both fields pass", async () => {
    const res = await get("/showcase/ui/api/validate-form?name=Ada&email=ada%40example.com");
    expect([res.status, await res.text()]).toEqual([200, VALIDATE_FORM_PASSED]);
  });
});

describe("headers fragment", () => {
  const HX = { "HX-Request": "true", "HX-Target": "div#show-headers-result", "HX-Current-URL": "https://example.com/showcase/ui/htmx" };

  it("pushes the step's URL, fires the demo's event, and echoes the HX headers it was sent", async () => {
    const res = await app.request("/showcase/ui/api/headers?step=2", { headers: HX }, minimumEnv);
    expect([res.status, res.headers.get("HX-Push-Url"), res.headers.get("HX-Trigger"), await res.text()]).toEqual([
      200,
      "/showcase/ui/htmx?step=2",
      "show-headers-stepped",
      headersBody([
        ["Step", "2"],
        ["enabled", "true"],
        ["boosted", "false"],
        ["requestType", "—"],
        ["source", "—"],
        ["target", "div#show-headers-result"],
        ["currentUrl", "https://example.com/showcase/ui/htmx"],
        ["readHxTarget", "div#show-headers-result"],
      ]),
    ]);
  });

  it("reports a request without HX headers as not htmx, every field empty", async () => {
    const res = await get("/showcase/ui/api/headers");
    expect([res.status, res.headers.get("HX-Push-Url"), await res.text()]).toEqual([
      200,
      "/showcase/ui/htmx?step=1",
      headersBody([
        ["Step", "1"],
        ["enabled", "false"],
        ["boosted", "false"],
        ["requestType", "—"],
        ["source", "—"],
        ["target", "—"],
        ["currentUrl", "—"],
        ["readHxTarget", "—"],
      ]),
    ]);
  });

  it("refuses a step no button sends with 400, setting no HX header", async () => {
    const res = await get("/showcase/ui/api/headers?step=4");
    expect([res.headers.get("HX-Push-Url"), res.headers.get("HX-Trigger"), ...(await refusedField(res))]).toEqual([null, null, 400, "step"]);
  });
});

describe("htmx page", () => {
  it("renders every new demo's swap target", async () => {
    const res = await get("/showcase/ui/htmx");
    const html = await res.text();
    const tags = [...html.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*>/g)];
    const carriers = (id: string) => tags.filter(([tag]) => readAttributes(tag).id === id).map(([, name]) => name);

    expect(res.status).toBe(200);
    expect({
      [SHOW_FEED_ID]: carriers(SHOW_FEED_ID),
      [SHOW_DIALOG_ID]: carriers(SHOW_DIALOG_ID),
      [SHOW_DIALOG_BODY_ID]: carriers(SHOW_DIALOG_BODY_ID),
      [SHOW_OOB_LOG_ID]: carriers(SHOW_OOB_LOG_ID),
      [SHOW_OOB_BADGE_ID]: carriers(SHOW_OOB_BADGE_ID),
      [SHOW_VALIDATE_FORM_ID]: carriers(SHOW_VALIDATE_FORM_ID),
      [SHOW_HEADERS_ID]: carriers(SHOW_HEADERS_ID),
    }).toEqual({
      [SHOW_FEED_ID]: ["ul"],
      [SHOW_DIALOG_ID]: ["dialog"],
      [SHOW_DIALOG_BODY_ID]: ["div"],
      [SHOW_OOB_LOG_ID]: ["ul"],
      [SHOW_OOB_BADGE_ID]: ["span"],
      [SHOW_VALIDATE_FORM_ID]: ["div"],
      [SHOW_HEADERS_ID]: ["dl"],
    });
  });
});
