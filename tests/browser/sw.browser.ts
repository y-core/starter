import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const ORIGIN = "https://127.0.0.1:8788";
const ELSEWHERE = "/showcase/ui";

test.use({ serviceWorkers: "allow" });

async function registered(page: Page): Promise<{ scriptURL: string; scope: string }> {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return { scriptURL: registration.active?.scriptURL ?? "", scope: registration.scope };
  });
}

async function shellPaths(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const pathOf = (url: string | null | undefined) => new URL(url ?? "", location.href).pathname;
    return [
      pathOf(document.querySelector("link[rel='stylesheet']")?.getAttribute("href")),
      pathOf(document.querySelector("script[type='module']")?.getAttribute("src")),
      pathOf(document.querySelector("svg use")?.getAttribute("href")),
    ];
  });
}

async function cached(page: Page): Promise<{ names: string[]; paths: string[] }> {
  return page.evaluate(async () => {
    const names = await caches.keys();
    const paths = [];
    for (const name of names) {
      for (const request of await (await caches.open(name)).keys()) paths.push(new URL(request.url).pathname);
    }
    return { names, paths };
  });
}

async function stylesheetApplied(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const link = document.querySelector<HTMLLinkElement>("link[rel='stylesheet']");
    return (link?.sheet?.cssRules.length ?? 0) > 0;
  });
}

test("registers /sw.js over the whole origin", async ({ page }) => {
  await page.goto("/");
  expect(await registered(page)).toEqual({ scriptURL: `${ORIGIN}/sw.js`, scope: `${ORIGIN}/` });
});

test("precaches the page's stylesheet, module script and sprite sheet, and the offline page, into one cache", async ({ page }) => {
  await page.goto("/");
  await registered(page);
  const shell = await shellPaths(page);
  const { names, paths } = await cached(page);

  expect(names).toHaveLength(1);
  expect(paths).toEqual(expect.arrayContaining([...shell, "/offline"]));
});

test("serves the offline page from the worker when a navigation cannot reach the network, and the real page once back online", async ({
  context,
  page,
  browserName,
}) => {
  // warden-allow apps-testing-split-not-dropped — one engine's skip, naming its task
  test.skip(
    browserName === "firefox",
    "chore-261226-16: Firefox's offline emulation leaves the service worker's own fetch online, so the fallback is never reached",
  );
  await page.goto(ELSEWHERE);
  const heading = await page.getByRole("heading", { level: 1 }).textContent();
  await registered(page);
  await page.reload();

  await context.setOffline(true);
  const offline = await page.goto(ELSEWHERE);
  expect(offline?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You are offline");
  expect(await stylesheetApplied(page)).toBe(true);

  await context.setOffline(false);
  const online = await page.goto(ELSEWHERE);
  expect(online?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading ?? "");
});
