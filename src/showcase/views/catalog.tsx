/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import type { FC } from "@y-core/forge/render/jsx";
import { cn, Link } from "@y-core/forge/ui/core";

import { SHOWCASE_PATHS } from "../model/paths";
import type { CatalogAlternative, ShowcasePage } from "./types";

/** The bands the table of contents reads in — a catalog entry names one, and nothing else groups. */
export type ShowcaseGroup = "Primitives" | "Forms & Controls" | "Bound Controls" | "Interaction & Overlay" | "Feedback" | "Chrome" | "Behavior";

/** Every catalog entry, keyed by the kebab-cased name of the component it shows. */
export const SECTIONS: { id: string; label: string; group: ShowcaseGroup; page: ShowcasePage }[] = [
  { id: "accordion", label: "Accordion", group: "Behavior", page: "index" },
  { id: "alert", label: "Alert", group: "Feedback", page: "interactive" },
  { id: "avatar", label: "Avatar", group: "Primitives", page: "index" },
  { id: "badge", label: "Badge", group: "Primitives", page: "index" },
  { id: "breadcrumbs", label: "Breadcrumbs", group: "Behavior", page: "index" },
  { id: "drawer", label: "Drawer", group: "Interaction & Overlay", page: "interactive" },
  { id: "empty-state", label: "EmptyState", group: "Feedback", page: "index" },
  { id: "file-input", label: "FileInput", group: "Forms & Controls", page: "index" },
  { id: "filter", label: "Filter", group: "Forms & Controls", page: "index" },
  { id: "indicator", label: "Indicator", group: "Primitives", page: "index" },
  { id: "join", label: "Join", group: "Forms & Controls", page: "index" },
  { id: "kbd", label: "Kbd", group: "Primitives", page: "index" },
  { id: "link", label: "Link", group: "Primitives", page: "index" },
  { id: "pagination", label: "Pagination", group: "Behavior", page: "index" },
  { id: "stat", label: "Stat", group: "Primitives", page: "index" },
  { id: "status", label: "Status", group: "Primitives", page: "index" },
  { id: "steps", label: "Steps", group: "Behavior", page: "index" },
  { id: "timeline", label: "Timeline", group: "Behavior", page: "index" },
  { id: "carousel", label: "Carousel", group: "Behavior", page: "interactive" },
  { id: "table", label: "Table", group: "Primitives", page: "index" },
  { id: "button", label: "Button", group: "Primitives", page: "index" },
  { id: "card", label: "Card", group: "Primitives", page: "index" },
  { id: "dialog", label: "Dialog", group: "Interaction & Overlay", page: "interactive" },
  { id: "field", label: "Field", group: "Forms & Controls", page: "index" },
  { id: "form", label: "Form", group: "Forms & Controls", page: "index" },
  { id: "form-field", label: "FormField", group: "Forms & Controls", page: "index" },
  { id: "icon", label: "Icon", group: "Primitives", page: "index" },
  { id: "input", label: "Input", group: "Forms & Controls", page: "index" },
  { id: "label", label: "Label", group: "Forms & Controls", page: "index" },
  { id: "popover", label: "Popover", group: "Interaction & Overlay", page: "interactive" },
  { id: "progress", label: "Progress", group: "Primitives", page: "index" },
  { id: "select", label: "Select", group: "Forms & Controls", page: "index" },
  { id: "separator", label: "Separator", group: "Primitives", page: "index" },
  { id: "skeleton", label: "Skeleton", group: "Primitives", page: "index" },
  { id: "slider", label: "Slider", group: "Forms & Controls", page: "interactive" },
  { id: "spinner", label: "Spinner", group: "Primitives", page: "index" },
  { id: "stack", label: "Stack", group: "Primitives", page: "index" },
  { id: "switch", label: "Switch", group: "Forms & Controls", page: "index" },
  { id: "textarea", label: "Textarea", group: "Forms & Controls", page: "index" },
  { id: "toast", label: "Toast", group: "Feedback", page: "interactive" },
  { id: "toggle", label: "Toggle", group: "Forms & Controls", page: "index" },
  { id: "toggle-group", label: "ToggleGroup", group: "Forms & Controls", page: "interactive" },
  { id: "toolbar", label: "Toolbar", group: "Chrome", page: "interactive" },
  { id: "menu", label: "Menu", group: "Interaction & Overlay", page: "interactive" },
  { id: "tabs", label: "Tabs", group: "Behavior", page: "interactive" },
  { id: "collapsible", label: "Collapsible", group: "Behavior", page: "index" },
  { id: "tooltip", label: "Tooltip", group: "Interaction & Overlay", page: "interactive" },
  { id: "checkbox-group", label: "CheckboxGroup", group: "Forms & Controls", page: "index" },
  { id: "radio-group", label: "RadioGroup", group: "Forms & Controls", page: "index" },
  { id: "meter", label: "Meter", group: "Primitives", page: "index" },
  { id: "number-field", label: "NumberField", group: "Forms & Controls", page: "interactive" },
  { id: "otp-input", label: "OtpInput", group: "Forms & Controls", page: "index" },
  { id: "scroll-area", label: "ScrollArea", group: "Behavior", page: "index" },
  { id: "turnstile-widget", label: "Turnstile playground", group: "Forms & Controls", page: "turnstile" },
  { id: "turnstile-variants", label: "Turnstile sizes and modes", group: "Forms & Controls", page: "turnstile" },
  { id: "turnstile-resilience", label: "Turnstile resilience", group: "Forms & Controls", page: "turnstile" },
  { id: "turnstile-verify", label: "Turnstile verification", group: "Forms & Controls", page: "turnstile" },
  { id: "turnstile-keys", label: "Turnstile test keys", group: "Forms & Controls", page: "turnstile" },
  { id: "htmx-demos", label: "HTMX Demos", group: "Behavior", page: "htmx" },
  { id: "theme", label: "Theme", group: "Chrome", page: "chrome" },
  { id: "tokens", label: "Shape tokens", group: "Chrome", page: "chrome" },
  { id: "resumable", label: "Resumable", group: "Behavior", page: "runtime" },
  { id: "native-and-reactive", label: "Native vs Bound", group: "Bound Controls", page: "runtime" },
  { id: "controls-input", label: "Bound Input", group: "Bound Controls", page: "runtime" },
  { id: "controls-select", label: "Bound Select", group: "Bound Controls", page: "runtime" },
  { id: "controls-slider", label: "Bound Slider", group: "Bound Controls", page: "runtime" },
  { id: "controls-switch", label: "Bound Switch", group: "Bound Controls", page: "runtime" },
  { id: "controls-textarea", label: "Bound Textarea", group: "Bound Controls", page: "runtime" },
  { id: "controls-toggle-group", label: "Bound ToggleGroup", group: "Bound Controls", page: "runtime" },
  { id: "controls-toggle", label: "Bound Toggle", group: "Bound Controls", page: "runtime" },
  { id: "controls-number-field", label: "Bound NumberField", group: "Bound Controls", page: "runtime" },
  { id: "controls-otp-input", label: "Bound OtpInput", group: "Bound Controls", page: "runtime" },
  { id: "controls-radio-group", label: "Bound RadioGroup", group: "Bound Controls", page: "runtime" },
  { id: "controls-checkbox-group", label: "Bound CheckboxGroup", group: "Bound Controls", page: "runtime" },
  { id: "controls-file-input", label: "Bound FileInput", group: "Bound Controls", page: "runtime" },
  { id: "chrome-dock", label: "Chrome Dock", group: "Chrome", page: "chrome" },
  { id: "chrome-navbar", label: "Chrome Navbar", group: "Chrome", page: "chrome" },
  { id: "chrome-toolbar", label: "Chrome Toolbar", group: "Chrome", page: "chrome" },
  { id: "flash", label: "Flash", group: "Feedback", page: "htmx" },
  { id: "lazy", label: "Lazy", group: "Behavior", page: "runtime" },
  { id: "roving-focus", label: "Roving focus", group: "Behavior", page: "runtime" },
  { id: "nav-drawer", label: "Nav drawer", group: "Behavior", page: "runtime" },
  { id: "after-transitions", label: "registerAfterTransitions", group: "Behavior", page: "runtime" },
  { id: "tone-surface", label: "resolveToneSurfaceClasses", group: "Primitives", page: "index" },
  { id: "qr-code", label: "QrCode", group: "Primitives", page: "index" },
  { id: "copy-button", label: "CopyButton", group: "Interaction & Overlay", page: "interactive" },
  { id: "download-button", label: "DownloadButton", group: "Interaction & Overlay", page: "interactive" },
  { id: "print-button", label: "PrintButton", group: "Interaction & Overlay", page: "interactive" },
];

interface CatalogSectionProps {
  id: string;
  title: string;
  children: unknown;
}

const CatalogHeading: FC<{ children: unknown }> = ({ children }) => (
  <h2 class='border-b border-border pb-2 text-base font-semibold text-foreground'>{children}</h2>
);

/** A row of specimens, wrapping — the shape a band takes when its children are variants of one thing. @internal */
export const CatalogRow: FC<{ children: unknown }> = ({ children }) => <div class='flex flex-wrap items-start gap-4'>{children}</div>;

/** One catalog band: an anchored section headed by its component's name. @internal */
export const CatalogSection: FC<CatalogSectionProps> = ({ id, title, children }) => (
  <section id={id} class='scroll-mt-24 space-y-4'>
    <CatalogHeading>{title}</CatalogHeading>
    <CatalogRow>{children}</CatalogRow>
  </section>
);

/** The same band, for a demo that is one column rather than a row of specimens. @internal */
export const CatalogStack: FC<CatalogSectionProps> = ({ id, title, children }) => (
  <section id={id} class='scroll-mt-24 space-y-4'>
    <CatalogHeading>{title}</CatalogHeading>
    <div class='space-y-4'>{children}</div>
  </section>
);

// `w-full` and no cap: a band is a flex row, and an item measured at a cap leaves room on its line
// for the next specimen to land beside the sentence.
/** A band's own note — a line about the specimens, on a row of its own. @internal */
export const CatalogNote: FC<{ children: unknown }> = ({ children }) => <p class='w-full text-sm text-pretty text-muted-foreground'>{children}</p>;

/** A titled column within a band, for a demo read as two things side by side. @internal */
export const CatalogGroup: FC<{ title: string; children: unknown }> = ({ title, children }) => (
  <div class='min-w-56 flex-1 space-y-2'>
    <h3 class='text-sm font-semibold text-foreground'>{title}</h3>
    {children}
  </div>
);

// Varied so a band with three alternatives does not read as a list of identical clauses.
const ALTERNATIVE_VERDICT = ["is likely more useful", "is the better choice", "is the better fit"] as const;

function sectionHref(id: string): string {
  const section = SECTIONS.find((entry) => entry.id === id);
  return section === undefined ? `#${id}` : `${SHOWCASE_PATHS[section.page]}#${id}`;
}

const sectionLabel = (id: string): string => SECTIONS.find((entry) => entry.id === id)?.label ?? id;

/** What a band's component is best at, and which neighbor answers the jobs it does not. @internal */
export const CatalogPurpose: FC<{ id: string; best: string; instead: readonly CatalogAlternative[] }> = ({ id, best, instead }) => (
  // `tone='secondary'` keeps every link on the same muted step as the sentence around it: the line is
  // a note, and the underline is enough of an affordance without a second color in it.
  <CatalogNote>
    {sectionLabel(id)} is best when {best}.{" "}
    {instead.map((alternative, index) => (
      <>
        {index === 0 ? "When " : " — or when "}
        {alternative.when},{" "}
        <Link tone='secondary' href={sectionHref(alternative.id)}>
          {sectionLabel(alternative.id)}
        </Link>{" "}
        {ALTERNATIVE_VERDICT[index] ?? "is the better choice"}
        {index === instead.length - 1 ? "." : ""}
      </>
    ))}
  </CatalogNote>
);

/** A demo's facts list: each label beside its value from `sm` up, stacked below it. @internal */
export const factsClass = cn("grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]");

interface CatalogPanelProps extends CatalogSectionProps {
  description: string;
}

/** A card-shaped band: a heading, a line saying what it demonstrates, and the demo itself. @internal */
export const CatalogPanel: FC<CatalogPanelProps> = ({ id, title, description, children }) => (
  <section id={id} class='scroll-mt-24 space-y-4 rounded-2xl border border-border bg-card p-6'>
    <div>
      <h2 class='text-base font-semibold text-foreground'>{title}</h2>
      <p class='mt-1 text-sm text-muted-foreground'>{description}</p>
    </div>
    {children}
  </section>
);
