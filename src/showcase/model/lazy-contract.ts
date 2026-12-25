export const LAZY_DEMO_SCOPE = "show-lazy";

export const LAZY_DEMO_REF = "lazy-demo";

export const LAZY_DEMO_STATUS_REF = "lazy-status";

export const LAZY_DEMO_PENDING = "Not loaded yet — the module for this panel arrives when it scrolls into view.";

export const LAZY_DEMO_LOADED = "Loaded — the module was fetched and evaluated on first sight of this panel.";

export const LAZY_RETRY_REF = "lazy-retry-demo";

export const LAZY_RETRY_STATUS_REF = "lazy-retry-status";

// One below `registerLazyImport()`'s own `LAZY_MAX_ATTEMPTS`: the demo must fail every attempt but the last, so a
// larger number here would exhaust the budget and the panel would never load.
export const LAZY_RETRY_FAILURES = 2;

export const LAZY_RETRY_PENDING = "Not loaded yet — this anchor's first two loads will reject on purpose.";

export function lazyRetryAttempt(attempt: number): string {
  return `Attempt ${attempt} of ${LAZY_RETRY_FAILURES + 1} rejected — retrying.`;
}

export const lazyRetryLoaded = `Loaded on attempt ${LAZY_RETRY_FAILURES + 1}, after ${LAZY_RETRY_FAILURES} rejections.`;

export const LAZY_PANEL_ROWS: readonly { readonly name: string; readonly cost: string }[] = [
  { name: "Rich text editor", cost: "182 kB" },
  { name: "Chart renderer", cost: "94 kB" },
  { name: "Date picker", cost: "41 kB" },
  { name: "Syntax highlighter", cost: "77 kB" },
  { name: "Diff viewer", cost: "36 kB" },
];

export const LAZY_PANEL_TITLE = "Everything below arrived with the module";
