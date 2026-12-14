import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { serveTurnstileStandIn } from "@y-core/forge/testing/turnstile";

import { AUTH_FORGE_DIR } from "../../../config/auth-forge";
import { confirmMailedCode, nextTotpCode, runForge, signIn, startsWith, stopAuthForge, submitOnceArmed, test } from "./helpers";
import { AUTH_ORIGIN, CLIENT_SLUG, STARTER_ORIGIN } from "./hosts";
import { SEEDED_USERS } from "./seeded";

const STARTER_DIR = fileURLToPath(new URL("../../../", import.meta.url));
const BACKUPS = `${STARTER_ORIGIN}/admin/backups`;
const SIGNIN = `${AUTH_ORIGIN}/auth/signin`;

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

async function tamperedCallback(page: Page, param: "state" | "iss"): Promise<string> {
  // Through the context's own request client, which shares the page's cookies: a route cannot see a redirect hop.
  const signin = await page.request.get(`${STARTER_ORIGIN}/auth/signin?next=%2Fadmin%2Fbackups`, { maxRedirects: 0 });
  const authorize = await page.request.get(signin.headers()["location"] ?? "", { maxRedirects: 0 });
  const callback = new URL(authorize.headers()["location"] ?? "");
  expect(`${callback.origin}${callback.pathname}`).toBe(`${STARTER_ORIGIN}/auth/callback`);
  callback.searchParams.set(param, param === "iss" ? "https://attacker.localhost" : "tampered");
  return callback.href;
}

test("1. a sign-up through auth-forge's UI, with no grant on starter, ends at auth-forge's 403 No access", async ({ page }) => {
  const email = "newcomer@example.com";
  await page.goto(BACKUPS);
  await expect(page).toHaveURL(startsWith(SIGNIN));
  await page.getByRole("link", { name: "Create one" }).click();
  await confirmMailedCode(page, email, "Sign up");
  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/auth/enroll/totp`));
  await page.getByRole("button", { name: "Set up authenticator app" }).click();
  const uri = (await page.locator("[data-ref='totp-uri']").textContent())?.trim() ?? "";
  await page.getByLabel("Code from your app").fill(await nextTotpCode(uri, email));
  await submitOnceArmed(page, "Confirm the code");
  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/auth/verify`));
  await page.getByLabel("Verification code").fill(await nextTotpCode(uri, email));
  await submitOnceArmed(page, "Confirm");
  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/account/recovery-codes`));
  await page.getByRole("button", { name: "Generate recovery codes" }).click();
  const codes = ((await page.locator("[data-ref='recovery-codes']").textContent()) ?? "").split("\n").map((code) => code.trim());
  await page.getByLabel("Recovery code").fill(codes.find((code) => code !== "") ?? "");
  const refused = page.waitForResponse((res) => res.url().startsWith(`${AUTH_ORIGIN}/authorize?`));
  await page.getByRole("button", { name: "Confirm the new codes" }).click();

  expect((await refused).status()).toBe(403);
  await expect(page).toHaveTitle(/No access/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You do not have access to Starter");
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

test("5. a callback carrying a tampered state or iss is refused with 400", async ({ page }) => {
  expect(await signInAtBackups(page, "member")).toBe(403);

  for (const param of ["state", "iss"] as const) {
    const res = await page.goto(await tamperedCallback(page, param));

    expect(res?.status(), param).toBe(400);
  }
});

test("6. the navbar's sign-out, confirmed on auth-forge, lands on starter's / and the next guarded visit asks for sign-in", async ({ page }) => {
  await signInAtBackups(page, "member");
  await page.goto(`${STARTER_ORIGIN}/`);
  const nav = page.getByRole("navigation", { name: "Primary" });
  await nav.getByRole("button", { name: "Account" }).click();
  await nav.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/signout?`));
  await page.getByRole("button", { name: "Sign out", exact: true }).click();

  await expect(page).toHaveURL(`${STARTER_ORIGIN}/`);
  await page.goto(BACKUPS);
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

test("8. with auth-forge stopped, a signed-in visitor's guarded page answers 503 Sign-in is unavailable", async ({ page }) => {
  await signInAtBackups(page, "member");
  stopAuthForge();

  const res = await page.reload();

  expect(res?.status()).toBe(503);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign-in is unavailable");
});
