import { expect, test } from "@playwright/test";
import type { Download, Page } from "@playwright/test";
import { ANNOUNCE_SETTLE_MS, ANNOUNCER_REGION_SLOTS, DOWNLOAD_BUTTON_ATTRS } from "@y-core/forge/ui/contracts";

import { SHOWCASE_PATHS } from "../../../src/showcase/model/paths";
import { DOWNLOAD_SAMPLE } from "../../../src/showcase/model/showcase.content";

const MAIN = "#main-content";
const DOWNLOAD_BUTTON = `${MAIN} #download-button [data-slot~='download-button']`;
const PRINT_BUTTON = `${MAIN} #print-button [data-slot~='print-button']`;
const PASTED_OTP = `${MAIN} input[name='show-otp-paste']`;

async function readDownload(download: Download): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  for await (const chunk of await download.createReadStream()) text += decoder.decode(chunk as Uint8Array, { stream: true });
  return text + decoder.decode();
}

function politeRegion(page: Page): Promise<string> {
  return page.evaluate((slot) => document.querySelector(`[data-slot='${slot}']`)?.textContent ?? "", ANNOUNCER_REGION_SLOTS.polite);
}

// A real paste from the system clipboard: Firefox hands a script-built `ClipboardEvent` an empty `clipboardData`
// whatever `DataTransfer` it was given. Each engine refuses a permission name it does not know.
const CLIPBOARD_PERMISSIONS: Record<string, string[]> = { chromium: ["clipboard-read", "clipboard-write"], webkit: [], firefox: [] };

test.describe("OtpInput on the component catalog", () => {
  test("keeps only the digits of a pasted code", async ({ page, context, browserName }) => {
    await context.grantPermissions(CLIPBOARD_PERMISSIONS[browserName] ?? []);
    await page.goto(SHOWCASE_PATHS.index);
    await page.evaluate(() => navigator.clipboard.writeText("123 456"));

    await page.locator(PASTED_OTP).focus();
    await page.keyboard.press("ControlOrMeta+V");

    await expect(page.locator(PASTED_OTP)).toHaveValue("123456");
  });
});

test.describe("the action buttons on the interactive page", () => {
  test("DownloadButton saves its value under its filename, then announces the download politely", async ({ page }) => {
    await page.goto(SHOWCASE_PATHS.interactive);
    const started = await page.locator(DOWNLOAD_BUTTON).getAttribute(DOWNLOAD_BUTTON_ATTRS.started);
    if (!started) throw new Error(`DownloadButton rendered no ${DOWNLOAD_BUTTON_ATTRS.started} announcement`);

    const [download] = await Promise.all([page.waitForEvent("download"), page.click(DOWNLOAD_BUTTON)]);

    expect(download.suggestedFilename()).toBe(DOWNLOAD_SAMPLE.filename);
    expect(await readDownload(download)).toBe(DOWNLOAD_SAMPLE.value);
    await expect.poll(() => politeRegion(page), { timeout: ANNOUNCE_SETTLE_MS * 10 }).toContain(started);
  });

  test("PrintButton opens the print dialog once per press", async ({ page }) => {
    await page.addInitScript(() => {
      const counted = window as Window & { showcasePrints?: number };
      counted.showcasePrints = 0;
      window.print = () => {
        counted.showcasePrints = (counted.showcasePrints ?? 0) + 1;
      };
    });
    await page.goto(SHOWCASE_PATHS.interactive);

    await page.click(PRINT_BUTTON);
    await page.click(PRINT_BUTTON);

    await expect.poll(() => page.evaluate(() => (window as Window & { showcasePrints?: number }).showcasePrints)).toBe(2);
  });
});
