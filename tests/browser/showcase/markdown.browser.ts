import { expect, test } from "@playwright/test";

test("editing the source refreshes the preview with the server's rendering of a warning callout", async ({ page }) => {
  await page.goto("/showcase/markdown");
  await page.locator("#markdown-preview textarea[name='source']").fill("> [!WARNING] Careful\n> Body");

  await expect(page.locator("#show-markdown-preview .callout-warning .callout-title")).toHaveText("Careful");
});

test("Enter at the end of a list item continues the list, and the preview shows both items", async ({ page }) => {
  await page.goto("/showcase/markdown");
  const source = page.locator("#markdown-preview textarea[name='source']");
  await source.fill("- a");
  await source.press("End");
  await source.press("Enter");
  await expect(source).toHaveValue("- a\n- ");
  await source.press("b");

  await expect(page.locator("#show-markdown-preview li")).toHaveText(["a", "b"]);
});

test("Mod-B wraps the selection in strong emphasis", async ({ page }) => {
  await page.goto("/showcase/markdown");
  const source = page.locator("#markdown-preview textarea[name='source']");
  await source.fill("word");
  await source.press("ControlOrMeta+a");
  await source.press("ControlOrMeta+b");

  await expect(source).toHaveValue("**word**");
});

test("ticking a task box rewrites the source and the tally", async ({ page }) => {
  await page.goto("/showcase/markdown");
  const tasks = page.locator("#show-markdown-tasks");
  await expect(tasks.getByText(/ of 4 done$/)).toHaveText("1 of 4 done");
  await tasks.locator("input[type='checkbox'][value='4']").check();

  await expect(tasks.getByText(/ of 4 done$/)).toHaveText("2 of 4 done");
  await expect(tasks.locator("input[name='source']")).toHaveValue(
    "Release checklist\n\n- [x] Tag the release\n- [x] Publish the notes\n  - [ ] Link the [[Markdown]] page\n- [ ] Announce it",
  );
});

test("the CodeMirror editor is fetched only once its panel is seen, then replaces the textarea", async ({ page }) => {
  const fetched: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/markdown-viewport-")) fetched.push(request.url());
  });
  await page.goto("/showcase/markdown");
  await expect(page.locator("[data-ref='markdown-viewport-source']")).toBeVisible();
  expect(fetched).toEqual([]);

  await page.locator("#markdown-editor").scrollIntoViewIfNeeded();

  await expect(page.locator("#markdown-editor .cm-content")).toBeVisible();
  await expect(page.locator("[data-ref='markdown-viewport-source']")).toBeHidden();
});

test("typing in the CodeMirror editor refreshes the viewer with the server's rendering", async ({ page }) => {
  await page.goto("/showcase/markdown");
  await page.locator("#markdown-editor").scrollIntoViewIfNeeded();
  const content = page.locator("#markdown-editor .cm-content");
  await content.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("> [!TIP] Typed\n> Body");

  await expect(page.locator("#show-markdown-viewer .callout-tip .callout-title")).toHaveText("Typed");
});

test("the CodeMirror editor draws a resolved wiki link as a chip and leaves an unresolved one marked", async ({ page }) => {
  await page.goto("/showcase/markdown");
  await page.locator("#markdown-editor").scrollIntoViewIfNeeded();

  await expect(page.locator("#markdown-editor .cm-md-link-chip")).toHaveText(["Theme customiser", "the component catalog"]);
  await expect(page.locator("#markdown-editor .cm-md-unresolved")).toHaveText("Nowhere");
});

test("releasing the Style markdown toggle shows the CodeMirror editor's raw markdown, chips included, and pressing it styles it again", async ({
  page,
}) => {
  await page.goto("/showcase/markdown");
  await page.locator("#markdown-editor").scrollIntoViewIfNeeded();
  const styled = page.getByLabel("Style markdown");
  const toggle = page.locator("#markdown-editor [data-slot='toggle']", { hasText: "Style markdown" });
  await expect(styled).toBeEnabled();
  await expect(styled).toBeChecked();
  await toggle.click();
  await expect(styled).not.toBeChecked();
  await expect(page.locator("#markdown-editor .cm-md-link-chip")).toHaveCount(0);
  await expect(page.locator("#markdown-editor .cm-line").filter({ hasText: "**nothing outside it can reach the page**." })).toHaveCount(1);

  await toggle.click();
  await expect(styled).toBeChecked();
  await expect(page.locator("#markdown-editor .cm-md-link-chip")).toHaveCount(2);
});
