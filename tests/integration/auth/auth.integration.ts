import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { CSRF_FIELD_DEFAULT, issueTestCsrfToken, readCsrfSubject } from "@y-core/forge/testing/form";
import { deriveRecoveryCodes } from "@y-core/forge/testing/totp";
import { serveTurnstileStandIn } from "@y-core/forge/testing/turnstile";

import { AUTH_FORGE_DIR } from "../../../config/auth-forge";
import { fixtures } from "../../../src/app/secrets.fixtures";
import {
  confirmAppCode,
  confirmCode,
  confirmMailedCode,
  enrollNewAccount,
  nextTotpCode,
  runForge,
  signIn,
  startsWith,
  stopAuthForge,
  submitOnceArmed,
  submitSignIn,
  test,
} from "./helpers";
import { AUTH_ORIGIN, CLIENT_NAME, CLIENT_SLUG, STARTER_ORIGIN } from "./hosts";
import { SEEDED_TOTP_URI, SEEDED_USERS } from "./seeded";

const STARTER_DIR = fileURLToPath(new URL("../../../", import.meta.url));
const BACKUPS = `${STARTER_ORIGIN}/admin/backups`;
const SIGNIN = `${AUTH_ORIGIN}/auth/signin`;
const HOME = `${STARTER_ORIGIN}/`;

// Each case reads state an earlier one left on auth-forge and starter, and the last stops auth-forge, so they run in order in one worker.
test.describe.configure({ mode: "default" });

async function signInAtBackups(page: Page, user: keyof typeof SEEDED_USERS): Promise<number> {
  await page.goto(BACKUPS);
  const landed = page.waitForResponse(BACKUPS);
  await signIn(page, user);
  await expect(page).toHaveURL(BACKUPS);
  return (await landed).status();
}

function readDeletionCursor(): number {
  const out = execFileSync(
    "node_modules/.bin/wrangler",
    [
      ...["d1", "execute", "DB", "--local", "--env", "test", "--persist-to", ".wrangler/test-state", "--json"],
      ...["--command", "SELECT last_seq FROM auth_deletion_cursor WHERE id = 1"],
    ],
    { cwd: STARTER_DIR, encoding: "utf8" },
  );
  const [result] = JSON.parse(out) as { results: { last_seq: number }[] }[];
  return result?.results[0]?.last_seq ?? 0;
}

async function tamperedCallback(page: Page, param: "state" | "iss" | "code"): Promise<string> {
  // Through the context's own request client, which shares the page's cookies: a route cannot see a redirect hop.
  const signin = await page.request.get(`${STARTER_ORIGIN}/auth/signin?next=%2Fadmin%2Fbackups`, { maxRedirects: 0 });
  const authorize = await page.request.get(signin.headers()["location"] ?? "", { maxRedirects: 0 });
  const callback = new URL(authorize.headers()["location"] ?? "");
  expect(`${callback.origin}${callback.pathname}`).toBe(`${STARTER_ORIGIN}/auth/callback`);
  callback.searchParams.set(param, param === "iss" ? "https://attacker.localhost" : "tampered");
  return callback.href;
}

function navbar(page: Page): Locator {
  return page.getByRole("navigation", { name: "Primary" });
}

async function openAccountMenu(page: Page): Promise<Locator> {
  const nav = navbar(page);
  await nav.getByRole("button", { name: "Account" }).click();
  return nav;
}

function recordNavigations(page: Page): string[] {
  const seen: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) seen.push(frame.url());
  });
  return seen;
}

async function followFromMenu(page: Page, item: string): Promise<void> {
  const nav = await openAccountMenu(page);
  await nav.getByRole("menuitem", { name: item }).click();
}

async function expectSignedInAt(page: Page, url: string): Promise<void> {
  await expect(page).toHaveURL(url);
  const nav = await openAccountMenu(page);
  await expect(nav.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
}

async function mintCsrf(page: Page, path: string): Promise<string> {
  // The subject is the session's, read off the sign-out token every signed-in page carries.
  const navToken = (await page.locator(`input[name='${CSRF_FIELD_DEFAULT}']`).first().getAttribute("value")) ?? "";
  return issueTestCsrfToken(fixtures.APP_KEY_A, path, { subject: readCsrfSubject(navToken) });
}

function topLink(page: Page, kind: "up" | "app"): Locator {
  return page.locator(`[data-ref='auth-top-link'][data-kind='${kind}']`);
}

const SIGNIN_COOKIE = "__Host-auth-signin";

const FIRST_PAINT_KEY = "__integrationFirstPaint";

function recordFirstPaint(at: { origin: string; path: string; key: string }): void {
  // Serialized into the page as an init script, so it reaches nothing outside itself but `at`.
  if (location.origin !== at.origin || location.pathname !== at.path) return;
  // The first animation frame runs before the first paint, which waits for the page's render-blocking stylesheet.
  requestAnimationFrame(() => {
    const root = document.documentElement;
    Reflect.set(window, at.key, {
      colorScheme: getComputedStyle(root).colorScheme,
      theme: root.getAttribute("data-theme-preference"),
      dark: root.classList.contains("dark"),
    });
  });
}

function runAuthForgeSql(sql: string): void {
  execFileSync(
    "node_modules/.bin/wrangler",
    ["d1", "execute", "DB", "--local", "--env", "test", "--persist-to", ".wrangler/test-state", "--command", sql],
    { cwd: AUTH_FORGE_DIR, encoding: "utf8" },
  );
}

test("1. a sign-up through auth-forge's UI, with no grant on starter, ends at auth-forge's 403 You do not have access", async ({ page }) => {
  const email = "newcomer@example.com";
  await page.goto(BACKUPS);
  await expect(page).toHaveURL(startsWith(SIGNIN));
  await page.getByRole("link", { name: "Create an account" }).click();
  await confirmMailedCode(page, email, "Create account");
  await enrollNewAccount(page);
  const refused = page.waitForResponse((res) => res.url().startsWith(`${AUTH_ORIGIN}/authorize?`));
  await page.getByRole("button", { name: "Continue", exact: true }).click();

  expect((await refused).status()).toBe(403);
  await expect(page).toHaveTitle(new RegExp(`You do not have access to ${CLIENT_NAME}`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`You do not have access to ${CLIENT_NAME}`);
});

test("2. an administrator's round trip from /admin/backups through authorize and the callback answers 200", async ({ page }) => {
  expect(await signInAtBackups(page, "admin")).toBe(200);
  await expect(page).toHaveTitle("Backups — Forge Studio");
});

test("3. a member on /admin/backups is refused with 403 Administrators only", async ({ page }) => {
  expect(await signInAtBackups(page, "member")).toBe(403);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Administrators only");
});

test("4. withdrawing the admin role on auth-forge mid-session refuses the next request, with no callback between", async ({ page }) => {
  expect(await signInAtBackups(page, "admin")).toBe(200);
  runForge(AUTH_FORGE_DIR, ["auth", "client", "grant", CLIENT_SLUG, SEEDED_USERS.admin.email, "--role", "member", "--tests"]);
  const callbacks: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith(`${STARTER_ORIGIN}/auth/callback`)) callbacks.push(request.url());
  });

  const res = await page.reload();

  expect(res?.status()).toBe(403);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Administrators only");
  expect(callbacks).toEqual([]);
});

test("5. a callback carrying a tampered state or iss is refused with 400 Sign-in didn't finish", async ({ page }) => {
  expect(await signInAtBackups(page, "member")).toBe(403);

  for (const param of ["state", "iss"] as const) {
    const res = await page.goto(await tamperedCallback(page, param));

    expect(res?.status(), param).toBe(400);
    await expect(page.getByRole("heading", { level: 1 }), param).toHaveText("Sign-in didn't finish");
  }
});

test("6. the navbar's sign-out ends starter's and auth-forge's sessions in place, and the next sign-in asks for the code again", async ({
  page,
}) => {
  await signInAtBackups(page, "member");
  await page.goto(HOME);
  const navigations = recordNavigations(page);
  const nav = await openAccountMenu(page);
  await nav.getByRole("menuitem", { name: "Sign out" }).click();

  await expect(navbar(page).getByRole("menuitem", { name: "Sign in", includeHidden: true })).toBeAttached();
  await expect(page).toHaveURL(HOME);
  expect(navigations.every((seen) => seen === HOME)).toBe(true);
  await followFromMenu(page, "Sign in");
  await expect(page).toHaveURL(startsWith(SIGNIN));
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("7. an account deleted on auth-forge is pulled by the scheduled run, which advances the cursor and ends its starter session", async ({
  browser,
  page,
}) => {
  await signInAtBackups(page, "doomed");
  const before = readDeletionCursor();
  const adminContext = await browser.newContext();
  await serveTurnstileStandIn(adminContext);
  const admin = await adminContext.newPage();
  await admin.goto(SIGNIN);
  await signIn(admin, "admin");
  await admin.goto(`${AUTH_ORIGIN}/admin/users`);
  await admin.getByRole("row").filter({ hasText: SEEDED_USERS.doomed.email }).locator("[data-ref='admin-user-manage']").click();
  const removed = admin.waitForResponse((res) => res.request().method() === "POST" && res.url().startsWith(`${AUTH_ORIGIN}/admin/users/`));
  await admin.getByRole("button", { name: "Delete this account" }).click();
  expect((await removed).status()).toBe(204);
  await adminContext.close();

  // Miniflare serves its `/cdn-cgi/local` routes only to a loopback `Host`, never the `*.localhost` one the browser uses.
  const scheduled = await page.request.post(`https://127.0.0.1:${new URL(STARTER_ORIGIN).port}/cdn-cgi/local/scheduled`);

  expect(await scheduled.text()).toBe("ok");
  expect(readDeletionCursor()).toBeGreaterThan(before);
  await page.goto(BACKUPS);
  await expect(page).toHaveURL(startsWith(SIGNIN));
});

test("8. the navbar's Sign in leaves for auth-forge's sign-in and returns to the page it left, signed in", async ({ page }) => {
  await page.goto(HOME);
  await followFromMenu(page, "Sign in");

  await submitSignIn(page, "member");

  await expectSignedInAt(page, HOME);
});

test("9. the navbar's Sign up leaves for auth-forge's sign-up, and the new account returns signed in to the page it left", async ({ page }) => {
  const email = "redirect-newcomer@example.com";
  // An invite-only client sends a new account to the access-denied page, as case 1 shows; an open one grants it `member`.
  runForge(AUTH_FORGE_DIR, ["auth", "client", "update", CLIENT_SLUG, "--tests", "--policy", "open", "--default-role", "member", "--yes"]);
  try {
    await page.goto(HOME);
    await followFromMenu(page, "Sign up");
    await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/auth/signup`));

    await confirmMailedCode(page, email, "Create account");
    await enrollNewAccount(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await expectSignedInAt(page, HOME);
  } finally {
    runForge(AUTH_FORGE_DIR, ["auth", "client", "update", CLIENT_SLUG, "--tests", "--policy", "invite", "--yes"]);
  }
});

test("10. a stale-stepped administrator's change to /admin/backups is answered with Confirm it's you, which steps up at auth-forge and returns", async ({
  page,
}) => {
  // Case 4 withdrew the role.
  runForge(AUTH_FORGE_DIR, ["auth", "client", "grant", CLIENT_SLUG, SEEDED_USERS.admin.email, "--role", "admin", "--tests"]);
  expect(await signInAtBackups(page, "admin")).toBe(200);
  // workerd's clock cannot be moved, so the parent session's step-up is backdated past starter's 15-minute window.
  runAuthForgeSql(
    `UPDATE auth_sessions SET step_up_at = step_up_at - 1800000 WHERE user_id = (SELECT id FROM auth_users WHERE email = '${SEEDED_USERS.admin.email}')`,
  );
  // Reading the list is not the change, so the page still answers; only a state-changing request is held to the window.
  expect((await page.reload())?.status()).toBe(200);

  const stale = page.waitForResponse((res) => res.request().method() === "POST" && res.url() === BACKUPS);
  await page.evaluate(
    ({ action, field, token }) => {
      const form = Object.assign(document.createElement("form"), { method: "post", action });
      form.appendChild(Object.assign(document.createElement("input"), { type: "hidden", name: field, value: token }));
      document.body.appendChild(form);
      form.submit();
    },
    { action: BACKUPS, field: CSRF_FIELD_DEFAULT, token: await mintCsrf(page, "/admin/backups") },
  );
  expect((await stale).status()).toBe(403);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirm it's you");
  await page.getByRole("main").getByRole("link", { name: "Confirm it's you" }).click();

  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/auth/verify`));
  const landed = page.waitForRequest((req) => req.url() === BACKUPS && req.isNavigationRequest());
  await confirmCode(page, "Authenticator app code", await nextTotpCode(SEEDED_TOTP_URI, SEEDED_USERS.admin.email));

  expect((await landed).method()).toBe("GET");
  await expect(page).toHaveURL(BACKUPS);
  await expect(page).toHaveTitle("Backups — Forge Studio");
});

test("11. a signed-in member's Account link opens auth-forge's account page in a new tab, whose Back to starter link returns signed in", async ({
  context,
  page,
}) => {
  await page.goto(HOME);
  await followFromMenu(page, "Sign in");
  await submitSignIn(page, "traveler");
  await expectSignedInAt(page, HOME);
  const opened = context.waitForEvent("page");
  const answered = context.waitForEvent("response", (res) => {
    const url = new URL(res.url());
    return url.origin === AUTH_ORIGIN && url.pathname === "/account";
  });
  await navbar(page).getByRole("menuitem", { name: "Account" }).click();
  const tab = await opened;

  expect((await answered).status()).toBe(200);
  await expect(tab.getByRole("heading", { level: 1 })).toHaveText("Your account");
  const back = topLink(tab, "app");
  await expect(back).toHaveText(`‹ Back to ${CLIENT_NAME}`);
  await expect(back).toHaveAttribute("href", STARTER_ORIGIN);
  await back.click();
  await expectSignedInAt(tab, HOME);
  await expect(page).toHaveURL(HOME);
});

test("12. a callback that fails answers 400 Sign-in didn't finish, whose Sign in again link returns to the page the sign-in matched, else home", async ({
  context,
  page,
}) => {
  await page.goto(HOME);
  await followFromMenu(page, "Sign in");
  await expect(page).toHaveURL(startsWith(SIGNIN));
  const started = (await context.cookies(STARTER_ORIGIN)).map((cookie) => cookie.name);
  expect(started).toContain(SIGNIN_COOKIE);
  await context.clearCookies({ name: SIGNIN_COOKIE });
  const refused = page.waitForResponse((res) => res.url().startsWith(`${STARTER_ORIGIN}/auth/callback?`));

  await submitSignIn(page, "admin");

  expect((await refused).status()).toBe(400);
  await expect(page).toHaveTitle("Sign-in didn't finish — Forge Studio");
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign-in didn't finish");
  // The expired sign-in matched nothing, so it holds no page this browser chose to return to.
  const again = page.getByRole("link", { name: "Sign in again", exact: true });
  await expect(again).toHaveAttribute("href", "/auth/signin");
  await again.click();
  await expectSignedInAt(page, HOME);

  // A refused code fails a sign-in the callback did match, started from /admin/backups.
  const spent = await page.goto(await tamperedCallback(page, "code"));

  expect(spent?.status()).toBe(400);
  await expect(again).toHaveAttribute("href", "/auth/signin?next=%2Fadmin%2Fbackups");
  await again.click();
  await expectSignedInAt(page, BACKUPS);
  await expect(page).toHaveTitle("Backups — Forge Studio");
});

test("13. a sign-in with a recovery code lands on auth-forge's factors page, whose Continue button returns to starter signed in", async ({
  page,
}) => {
  const [code] = await deriveRecoveryCodes(SEEDED_TOTP_URI);
  await page.goto(HOME);
  await followFromMenu(page, "Sign in");
  await expect(page).toHaveURL(startsWith(SIGNIN));
  await confirmMailedCode(page, SEEDED_USERS.traveler.email, "Send a code");
  await page.getByRole("link", { name: "Use a recovery code instead", exact: true }).click();
  await expect(page.getByText("Enter one of your recovery codes.")).toBeVisible();
  await confirmCode(page, "Recovery code", code ?? "");

  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/account/factors`));
  await expect(page.getByText("You signed in with a recovery code", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: `Continue to ${CLIENT_NAME}`, exact: true }).click();
  await expectSignedInAt(page, HOME);
});

test("14. starter in dark mode under a light OS opens auth-forge's sign-in dark from its first paint", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(recordFirstPaint, { origin: AUTH_ORIGIN, path: "/auth/signin", key: FIRST_PAINT_KEY });
  await page.goto(HOME);
  const root = page.locator("html");
  await expect(async () => {
    await page.locator("[data-on-click='cycleTheme']").click();
    await expect(root).toHaveAttribute("data-theme-preference", "dark", { timeout: 1000 });
  }).toPass();

  await followFromMenu(page, "Sign in");

  await expect(page).toHaveURL(startsWith(SIGNIN));
  await expect(page.getByLabel("Email address")).toBeVisible();
  expect(await page.evaluate((key) => Reflect.get(window, key) as unknown, FIRST_PAINT_KEY)).toEqual({
    colorScheme: "dark",
    theme: "dark",
    dark: true,
  });
  await expect(root).toHaveAttribute("data-theme-preference", "dark");
  await expect(root).toHaveClass("dark");
});

test("15. two tabs that start a sign-in at once both finish it, each back at the page it left", async ({ context, page }) => {
  const other = await context.newPage();
  await page.goto(HOME);
  await followFromMenu(page, "Sign in");
  await expect(page).toHaveURL(startsWith(SIGNIN));
  await other.goto(BACKUPS);
  await expect(other).toHaveURL(startsWith(SIGNIN));

  await submitSignIn(page, "admin");
  await expectSignedInAt(page, HOME);
  // The first sign-in replaced the session the second tab's form was minted under, so that form is stale until reloaded.
  await other.reload();
  await other.getByLabel("Email address").fill(SEEDED_USERS.admin.email);
  await submitOnceArmed(other, "Send a code");
  await expect(other.locator("[data-ref='verify-signout']")).toHaveText("Not you? Sign out");
  await expect(other.getByLabel("Emailed code")).toHaveCount(0);
  await confirmAppCode(other, SEEDED_USERS.admin.email);

  await expectSignedInAt(other, BACKUPS);
  await expect(other).toHaveTitle("Backups — Forge Studio");
});

test("16. from auth-forge's account home, a subpage's up link returns to it, and its Back to starter link returns to starter signed in", async ({
  context,
  page,
}) => {
  await page.goto(HOME);
  await followFromMenu(page, "Sign in");
  await submitSignIn(page, "traveler");
  await expectSignedInAt(page, HOME);
  const opened = context.waitForEvent("page");
  await navbar(page).getByRole("menuitem", { name: "Account" }).click();
  const tab = await opened;
  await expect(tab.getByRole("heading", { level: 1 })).toHaveText("Your account");

  await tab.getByRole("link", { name: "Sessions", exact: true }).click();
  await expect(tab).toHaveURL(startsWith(`${AUTH_ORIGIN}/account/sessions`));
  await expect(topLink(tab, "app")).toHaveCount(0);
  await topLink(tab, "up").click();
  // The up link names no client: the account home remembers the app from the visit that did.
  await expect(tab).toHaveURL(`${AUTH_ORIGIN}/account`);
  await expect(topLink(tab, "app")).toHaveText(`‹ Back to ${CLIENT_NAME}`);
  await topLink(tab, "app").click();

  await expectSignedInAt(tab, HOME);
});

test("17. with auth-forge stopped, a signed-in visitor's guarded page answers 503 Sign-in is unavailable", async ({ page }) => {
  await signInAtBackups(page, "member");
  stopAuthForge();

  const res = await page.reload();

  expect(res?.status()).toBe(503);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign-in is unavailable");
});
