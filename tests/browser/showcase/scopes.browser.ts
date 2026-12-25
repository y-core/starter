import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const CATALOG_PAGES = [
  "/showcase/ui",
  "/showcase/ui/interactive",
  "/showcase/ui/runtime",
  "/showcase/ui/htmx",
  "/showcase/ui/turnstile",
  "/showcase/ui/chrome",
];

const LAZY_PANEL = "[data-ref='lazy-demo']";
const LAZY_STATUS = "[data-ref='lazy-status']";
const LAZY_RETRY_PANEL = "[data-ref='lazy-retry-demo']";
const LAZY_RETRY_STATUS = "[data-ref='lazy-retry-status']";

const LAZY_ROWS = ["Rich text editor182 kB", "Chart renderer94 kB", "Date picker41 kB", "Syntax highlighter77 kB", "Diff viewer36 kB"];

for (const path of CATALOG_PAGES) {
  test(`${path} resumes its scopes with no resume warning or setup error`, async ({ page }) => {
    const reports: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "warning" || message.type() === "error") reports.push(message.text());
    });
    const served = await (await page.request.get(path)).text();

    const response = await page.goto(path);
    await page.waitForLoadState("load");

    expect(response?.status()).toBe(200);
    const servedToc = served.slice(
      served.indexOf('<nav aria-label="On this page"'),
      served.indexOf("</nav>", served.indexOf('<nav aria-label="On this page"')),
    );
    expect([servedToc.length > 0, servedToc.split('aria-current="location"').length - 1]).toEqual([true, 0]);
    const target = (await page.locator("[data-scope='show-toc'] a[href^='#']").first().getAttribute("href")) ?? "";
    await page.locator(target).evaluate((section) => section.scrollIntoView({ block: "start" }));
    await expect(page.locator("[data-scope='show-toc'] [aria-current='location']")).toHaveCount(1);
    expect(reports.filter((text) => text.includes("[resume]"))).toEqual([]);
  });
}

test("the theme toggle changes the document's theme preference", async ({ page }) => {
  await page.goto("/showcase/ui/interactive");
  const root = page.locator("html");
  const before = await root.getAttribute("data-theme-preference");

  await page.locator("[data-on-click='cycleTheme']").click();

  await expect(root).not.toHaveAttribute("data-theme-preference", before as string);
});

test("a menu trigger opens its popup and reports itself expanded", async ({ page }) => {
  await page.goto("/showcase/ui/interactive");
  const trigger = page.locator("[data-slot~='menu-trigger'][commandfor='show-file-menu']");

  await trigger.click();

  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(await page.evaluate(() => document.querySelector("#show-file-menu")?.matches(":popover-open"))).toBe(true);
});

test("a dismissible toast is removed by its close button", async ({ page }) => {
  await page.goto("/showcase/ui/interactive");
  const untimedDismissible = page.locator("#toast [data-slot~='toast']:has([data-slot~='toast-close']):not([data-scope='show-toast-cycle'] *)");
  const before = await untimedDismissible.count();
  expect(before).toBeGreaterThan(0);

  await untimedDismissible.first().locator("[data-slot~='toast-close']").click();

  await expect(untimedDismissible).toHaveCount(before - 1);
});

test("the cycling toast, once dismissed, leaves its box empty and then returns with its own timer running", async ({ page }) => {
  await page.goto("/showcase/ui/interactive");
  const toast = page.locator("[data-scope='show-toast-cycle'] [data-slot~='toast']");
  await expect(toast).toHaveCount(1);

  await toast.locator("[data-slot~='toast-close']").click();
  await page.mouse.move(0, 0);

  await expect(toast).toHaveCount(0);
  await expect(toast).toHaveCount(1);
  await expect(toast).toContainText("Timed");
  await expect(toast).toHaveCount(0, { timeout: 10_000 });
});

test("the carousel dots follow the strip before any dot is pressed", async ({ page }) => {
  await page.goto("/showcase/ui/interactive");
  const current = page.locator("[data-scope='show-carousel']").first().locator("[data-slot~='carousel-dots'] [aria-current]");
  await expect(current).toHaveAttribute("href", "#show-carousel-1");

  await page.locator("#show-carousel-2").evaluate((slide) => slide.scrollIntoView({ inline: "start", block: "center" }));

  await expect(current).toHaveAttribute("href", "#show-carousel-2");
});

test("the lazy panel shows its pending line and no rows until it is scrolled into view", async ({ page }) => {
  await page.goto("/showcase/ui/runtime");
  const anchor = page.locator(LAZY_PANEL);

  await expect(anchor.locator(LAZY_STATUS)).toHaveText("Not loaded yet — the module for this panel arrives when it scrolls into view.");
  await expect(anchor.locator("li")).toHaveCount(0);

  await anchor.scrollIntoViewIfNeeded();

  await expect(anchor.locator("li")).toHaveCount(LAZY_ROWS.length);
});

test("the lazy panel loads its module when scrolled into view and renders the deferred rows", async ({ page }) => {
  await page.goto("/showcase/ui/runtime");
  const anchor = page.locator(LAZY_PANEL);

  await anchor.scrollIntoViewIfNeeded();

  await expect(anchor.locator(LAZY_STATUS)).toHaveText("Loaded — the module was fetched and evaluated on first sight of this panel.");
  await expect(anchor.locator("p")).toHaveText([
    "Loaded — the module was fetched and evaluated on first sight of this panel.",
    "Everything below arrived with the module",
  ]);
  await expect(anchor.locator("ul")).toHaveCount(1);
  await expect(anchor.locator("ul > li")).toHaveText(LAZY_ROWS);
});

test("the retry panel reports each rejected load, then renders once an attempt resolves", async ({ page }) => {
  await page.goto("/showcase/ui/runtime");
  const anchor = page.locator(LAZY_RETRY_PANEL);

  await expect(anchor.locator(LAZY_RETRY_STATUS)).toHaveText("Not loaded yet — this anchor's first two loads will reject on purpose.");
  await page.evaluate((selector) => {
    const status = document.querySelector(selector);
    const seen: string[] = [];
    Object.assign(window, { retryStatuses: seen });
    if (status !== null)
      new MutationObserver(() => seen.push(status.textContent ?? "")).observe(status, { childList: true, characterData: true, subtree: true });
  }, LAZY_RETRY_STATUS);
  await anchor.scrollIntoViewIfNeeded();

  await expect(anchor.locator(LAZY_RETRY_STATUS)).toHaveText("Loaded on attempt 3, after 2 rejections.");
  await expect(anchor.locator("ul > li")).toHaveText(LAZY_ROWS);
  const statuses = await page.evaluate(() => (window as Window & { retryStatuses?: string[] }).retryStatuses ?? []);
  expect(statuses).toEqual([
    "Attempt 1 of 3 rejected — retrying.",
    "Attempt 2 of 3 rejected — retrying.",
    "Loaded on attempt 3, after 2 rejections.",
  ]);
});

const ROVING_GROUP = "[data-ref='roving-demo']";
const ROVING_LABELS = ["Inbox", "Drafts", "Sent", "Archive", "Spam", "Trash"];
const DRAWER = "[data-ref='nav-drawer-demo']";
const drawerSummary = `${DRAWER} > summary`;

async function openRuntime(page: Page) {
  await page.goto("/showcase/ui/runtime");
  // Both scopes resume in one eager pass, so the roving tab stop also signals that the drawer is mounted.
  await expect(page.locator(`${ROVING_GROUP} [tabindex='0']`)).toHaveCount(1);
}

const rovingItem = (page: Page, name: string) => page.locator(ROVING_GROUP).getByRole("button", { name, exact: true });

const tabStops = (page: Page) =>
  page
    .locator(`${ROVING_GROUP} button`)
    .evaluateAll((items) => items.filter((item) => item.getAttribute("tabindex") === "0").map((item) => item.textContent));

async function expectFocusOn(page: Page, name: string) {
  await expect(rovingItem(page, name)).toBeFocused();
  expect(await tabStops(page)).toEqual([name]);
}

const rootOverflow = (page: Page) => page.evaluate(() => document.documentElement.style.overflow);

const isInert = (page: Page, selector: string) => page.locator(selector).evaluate((element) => (element as HTMLElement).inert);

const closeButton = (page: Page) => page.locator(DRAWER).getByRole("button", { name: "Close", exact: true });

async function openDrawer(page: Page) {
  await page.locator(drawerSummary).click();
  await expect(page.locator(DRAWER)).toHaveAttribute("open", "");
  await expect(closeButton(page)).toBeFocused();
}

test("the roving group has exactly one tab stop on first load, on the item marked active", async ({ page }) => {
  await openRuntime(page);
  const tabindexes = await page
    .locator(`${ROVING_GROUP} button`)
    .evaluateAll((items) => items.map((item) => [item.textContent, item.getAttribute("tabindex")]));
  expect(tabindexes).toEqual(ROVING_LABELS.map((label) => [label, label === "Drafts" ? "0" : "-1"]));
});

test("ArrowDown skips the disabled item, keeps the aria-disabled one, and both arrows wrap", async ({ page }) => {
  await openRuntime(page);
  await rovingItem(page, "Drafts").focus();

  for (const [key, landing] of [
    ["ArrowDown", "Archive"],
    ["ArrowDown", "Spam"],
    ["ArrowDown", "Trash"],
    ["ArrowDown", "Inbox"],
    ["ArrowUp", "Trash"],
  ] as const) {
    await page.keyboard.press(key);
    await expectFocusOn(page, landing);
  }
});

test("Home and End jump to the first and last items", async ({ page }) => {
  await openRuntime(page);
  await rovingItem(page, "Spam").focus();

  await page.keyboard.press("Home");
  await expectFocusOn(page, "Inbox");
  await page.keyboard.press("End");
  await expectFocusOn(page, "Trash");
});

test("typing a first letter moves to the next enabled item it starts", async ({ page }) => {
  await openRuntime(page);
  await rovingItem(page, "Trash").focus();

  await page.keyboard.press("s");

  await expectFocusOn(page, "Spam");
});

test("a horizontal arrow does not move focus in a vertical group", async ({ page }) => {
  await openRuntime(page);
  await rovingItem(page, "Inbox").focus();

  await page.keyboard.press("ArrowRight");

  await expect(rovingItem(page, "Inbox")).toBeFocused();
});

test("Tab leaves the roving group in one press", async ({ page }) => {
  await openRuntime(page);
  await rovingItem(page, "Drafts").focus();

  await page.keyboard.press("Tab");

  expect(await page.locator(ROVING_GROUP).evaluate((group) => group.contains(document.activeElement))).toBe(false);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
});

test("the drawer starts closed with the page scrollable", async ({ page }) => {
  await openRuntime(page);

  await expect(page.locator(DRAWER)).not.toHaveAttribute("open");
  expect(await rootOverflow(page)).toBe("");
});

test("opening the drawer focuses its first control, locks scrolling and makes the page behind inert", async ({ page }) => {
  await openRuntime(page);

  await openDrawer(page);

  await expect(closeButton(page)).toBeFocused();
  expect(await rootOverflow(page)).toBe("hidden");
  expect(await isInert(page, "#lazy")).toBe(true);
});

test("Escape closes the drawer, returns focus to its summary and releases the page", async ({ page }) => {
  await openRuntime(page);
  await openDrawer(page);
  await expect(closeButton(page)).toBeFocused();

  await page.keyboard.press("Escape");

  await expect(page.locator(DRAWER)).not.toHaveAttribute("open");
  await expect(page.locator(drawerSummary)).toBeFocused();
  await expect.poll(() => rootOverflow(page)).toBe("");
  await expect.poll(() => isInert(page, "#lazy")).toBe(false);
});

test("Tab cycles between the summary and the last link while the drawer is open", async ({ page }) => {
  await openRuntime(page);
  await openDrawer(page);
  const lastLink = page.locator(DRAWER).getByRole("link", { name: "Lazy", exact: true });

  await lastLink.focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(drawerSummary)).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  await expect(lastLink).toBeFocused();
});

test("a click on the backdrop closes the drawer", async ({ page }) => {
  await openRuntime(page);
  await openDrawer(page);

  await page.mouse.click(1000, 360);

  await expect(page.locator(DRAWER)).not.toHaveAttribute("open");
});

test("the Close button closes the drawer", async ({ page }) => {
  await openRuntime(page);
  await openDrawer(page);

  await closeButton(page).click();

  await expect(page.locator(DRAWER)).not.toHaveAttribute("open");
});

test("following a drawer link closes the drawer and navigates to its fragment", async ({ page }) => {
  await openRuntime(page);
  await openDrawer(page);

  await page.locator(DRAWER).getByRole("link", { name: "Lazy", exact: true }).click();

  await expect(page.locator(DRAWER)).not.toHaveAttribute("open");
  expect(new URL(page.url()).hash).toBe("#lazy");
});
