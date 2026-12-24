import { expect, test } from "@playwright/test";
import type { Page, Request } from "@playwright/test";
import { TURNSTILE_TEST_KEYS } from "@y-core/forge/testing/form";
import { serveTurnstileStandIn, TURNSTILE_STAND_IN_RENDERED } from "@y-core/forge/testing/turnstile";

import { SHOWCASE_PATHS } from "../../../src/showcase/model/paths";

const PLAYGROUND = `#main-content #turnstile-widget form[action='${SHOWCASE_PATHS.api.turnstileVerify}']`;
const SUBMIT = `${PLAYGROUND} button[type='submit']`;
const WIDGET = `${PLAYGROUND} [${TURNSTILE_STAND_IN_RENDERED}='rendered']`;
const THEME_TOGGLE = "[data-scope='theme'] button";

const HOLD_ATTRS = ["aria-disabled", "aria-busy"];

interface Recorded {
  showcaseHold?: string[];
}

async function watchHold(page: Page): Promise<void> {
  await page.locator(SUBMIT).evaluate((button, attrs) => {
    const recorded = window as Window & Recorded;
    recorded.showcaseHold = [];
    new MutationObserver((mutations) => {
      for (const { attributeName, oldValue } of mutations) recorded.showcaseHold?.push(`${attributeName ?? ""} was ${oldValue ?? "absent"}`);
    }).observe(button, { attributeFilter: attrs, attributeOldValue: true });
  }, HOLD_ATTRS);
}

function heldThenReleased(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as Window & Recorded).showcaseHold ?? []);
}

async function submitHeld(page: Page): Promise<Request> {
  await page.fill(`${PLAYGROUND} input[name='email']`, "reader@example.com");
  await watchHold(page);
  const [posted] = await Promise.all([page.waitForRequest((request) => request.method() === "POST"), page.click(SUBMIT)]);
  return posted;
}

async function expectHeldSubmission(page: Page, posted: Request): Promise<void> {
  expect(new URLSearchParams(posted.postData() ?? "").get("cf-turnstile-response")).toBe(TURNSTILE_TEST_KEYS.token);
  await expect
    .poll(() => heldThenReleased(page))
    .toEqual(["aria-disabled was absent", "aria-busy was absent", "aria-disabled was true", "aria-busy was true"]);
  for (const attr of HOLD_ATTRS) await expect(page.locator(SUBMIT)).not.toHaveAttribute(attr);
}

test.describe("the Turnstile playground's submit challenge", () => {
  test.use({ colorScheme: "light" });

  test.beforeEach(async ({ page, context }) => {
    await serveTurnstileStandIn(context);
    await page.route(`**${SHOWCASE_PATHS.api.turnstileVerify}`, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "" }));
    await page.goto(`${SHOWCASE_PATHS.turnstile}?challenge=submit`);
    await page.waitForSelector(WIDGET);
  });

  test("holds the press while the challenge runs, then posts the solved token", async ({ page }) => {
    const posted = await submitHeld(page);

    await expectHeldSubmission(page, posted);
  });

  test("re-renders the widget on a theme flip, and still holds the press and posts the token", async ({ page }) => {
    await page.locator(WIDGET).evaluate((widget, marker) => widget.removeAttribute(marker), TURNSTILE_STAND_IN_RENDERED);
    const toggle = page.locator(THEME_TOGGLE).first();
    for (let press = 0; press < 3 && !(await page.evaluate(() => document.documentElement.classList.contains("dark"))); press++) {
      await toggle.click();
    }
    expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
    await page.waitForSelector(WIDGET);

    const posted = await submitHeld(page);

    await expectHeldSubmission(page, posted);
  });
});
