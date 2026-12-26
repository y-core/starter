import { expect, test } from "@playwright/test";
import { ANNOUNCE_SETTLE_MS, ANNOUNCER_REGION_SLOTS } from "@y-core/forge/ui/contracts";

import { postAsEngine } from "../caller";

test.beforeEach(({ context, browserName, baseURL }) => postAsEngine(context, browserName, baseURL));

test("contact POST passes the origin guard, drawing the placeholder site key's 422 rather than a 403", async ({ page }) => {
  await page.goto("/");

  const posted = page.waitForResponse((response) => response.url().endsWith("/api/contact") && response.request().method() === "POST");

  await page.fill("#field-name", "Jane Example");
  await page.fill("#field-email", "jane@example.com");
  await page.fill("#field-message", "I would like help building a digital product.");
  await page.locator("[data-ref='contact-submit']").click();

  const response = await posted;
  expect(response.status()).toBe(422);
  expect(await response.text()).not.toContain("Forbidden");
});

test("swaps the 422 refusal into the result target rather than leaving the form looking inert", async ({ page }) => {
  await page.goto("/");
  const result = page.locator("#contact-result");
  expect((await result.innerHTML()).trim()).toBe("");

  const posted = page.waitForResponse((response) => response.url().endsWith("/api/contact") && response.request().method() === "POST");
  await page.fill("#field-name", "Jane Example");
  await page.fill("#field-email", "jane@example.com");
  await page.fill("#field-message", "I would like help building a digital product.");
  await page.locator("[data-ref='contact-submit']").click();

  expect((await posted).status()).toBe(422);
  await expect(result).not.toBeEmpty();
  await expect(result).toContainText("Please correct the following fields.");
});

test("speaks the 422 refusal once, through forge's failure announcement alone", async ({ page }) => {
  await page.addInitScript((slots) => {
    const writes: string[] = [];
    Object.assign(window, { announcerWrites: writes });
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        const region = mutation.target instanceof Element ? mutation.target.closest(slots.map((slot) => `[data-slot="${slot}"]`).join(",")) : null;
        if (region === null) continue;
        for (const node of mutation.addedNodes) writes.push(`${region.getAttribute("data-slot")}: ${node.textContent?.trim() ?? ""}`);
      }
    }).observe(document, { childList: true, subtree: true });
  }, Object.values(ANNOUNCER_REGION_SLOTS));
  await page.goto("/");

  const posted = page.waitForResponse((response) => response.url().endsWith("/api/contact") && response.request().method() === "POST");
  await page.fill("#field-name", "Jane Example");
  await page.fill("#field-email", "jane@example.com");
  await page.fill("#field-message", "I would like help building a digital product.");
  await page.locator("[data-ref='contact-submit']").click();
  expect((await posted).status()).toBe(422);
  await expect(page.locator(`[data-slot="${ANNOUNCER_REGION_SLOTS.assertive}"]`)).toContainText("Please correct the following fields.");
  // A second speaker would have queued on the same swap, so one more settle is all it could take.
  await page.waitForTimeout(ANNOUNCE_SETTLE_MS * 2);

  // warden-allow forge-consumption-upgrade-cast — a property this spec's own init script puts on `window`
  const writes = await page.evaluate(() => (window as unknown as { announcerWrites: string[] }).announcerWrites);
  expect(writes.filter((write) => write.includes("Please correct the following fields."))).toEqual([
    `${ANNOUNCER_REGION_SLOTS.assertive}: Please correct the following fields.`,
  ]);
});
