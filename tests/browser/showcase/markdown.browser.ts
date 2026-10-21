import { expect, test } from "@playwright/test";

test("editing the source refreshes the preview with the server's rendering of a warning callout", async ({ page }) => {
  await page.goto("/showcase/markdown");
  await page.locator("textarea[name='source']").fill("> [!WARNING] Careful\n> Body");

  await expect(page.locator("#show-markdown-preview .callout-warning .callout-title")).toHaveText("Careful");
});
