import { type Download, expect, type Page, test } from "@playwright/test";

import { postAsEngine } from "../caller";

/** The upload form over loopback https, from the file picker to the downloaded bytes. */

test.beforeEach(({ context, browserName, baseURL }) => postAsEngine(context, browserName, baseURL));

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);

const ANNOUNCER_POLITE = "[data-slot~='announcer'] [data-slot='announcer-polite']";

async function downloadedBytes(download: Download): Promise<Uint8Array> {
  const chunks: number[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(...(chunk as Uint8Array));
  return new Uint8Array(chunks);
}

async function uploadPng(page: Page): Promise<void> {
  await page.goto("/uploads");
  await page.locator("#field-file").evaluate(
    (input: HTMLInputElement, bytes: number[]) => {
      const picked = new DataTransfer();
      picked.items.add(new File([new Uint8Array(bytes)], "pixel.png", { type: "image/png" }));
      input.files = picked.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    [...PNG_BYTES],
  );
  await expect(page.locator("[data-ref='upload-form'] input[name='cf-turnstile-response']")).not.toHaveValue("", { timeout: 20_000 });

  const posted = page.waitForResponse((response) => response.url().endsWith("/api/uploads") && response.request().method() === "POST");
  await page.locator("[data-ref='upload-form'] button[type='submit']").click();

  expect((await posted).status()).toBe(200);
}

// Every spec one engine runs posts as one caller under one shared 5-per-minute limit, so each case here spends one upload.
test("swaps in a download link that downloads the same bytes that were uploaded", async ({ page }) => {
  await uploadPng(page);

  const link = page.locator("#upload-result a[download]");
  await expect(link).toHaveCount(1);
  await expect(link).toHaveText(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/);

  const downloading = page.waitForEvent("download");
  await link.click();
  const download = await downloading;

  expect(download.suggestedFilename()).toBe(await link.textContent());
  expect(await downloadedBytes(download)).toEqual(PNG_BYTES);
});

test("speaks the outcome through forge's announce region", async ({ page }) => {
  await uploadPng(page);
  await expect(page.locator("#upload-result a")).toHaveCount(1);

  const outcome = ((await page.locator("#upload-result").textContent()) ?? "").trim();
  const name = await page.locator("#upload-result a").textContent();

  expect(outcome).toBe(`${name} is ready; this link expires in 15 minutes.`);
  await expect.poll(async () => ((await page.locator(ANNOUNCER_POLITE).textContent()) ?? "").trim()).toBe(outcome);
});
