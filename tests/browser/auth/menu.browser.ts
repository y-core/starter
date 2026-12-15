import { expect, test } from "@playwright/test";

test("stacks the anonymous Account menu's Sign in link row above its Sign up link row, each returning to the page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Account" }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  const signinRow = menu.getByRole("menuitem", { name: "Sign in" });
  const signupRow = menu.getByRole("menuitem", { name: "Sign up" });

  await expect(signinRow).toHaveAttribute("href", "/auth/signin?next=%2F");
  await expect(signupRow).toHaveAttribute("href", "/auth/signup?next=%2F");
  const signin = await signinRow.boundingBox();
  const signup = await signupRow.boundingBox();
  if (signin === null || signup === null) throw new Error("an Account menu row has no box: it is not rendered");

  // Layout lands on sub-pixel offsets; one column means the left edges agree to within a pixel.
  expect(Math.abs(signup.x - signin.x)).toBeLessThan(1);
  expect(signup.y).toBeGreaterThanOrEqual(signin.y + signin.height);
});
