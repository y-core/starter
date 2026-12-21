import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { DevMailboxMessage } from "@y-core/forge/services/mail/dev";
import { deriveTotpCodes } from "@y-core/forge/testing/totp";
import { serveTurnstileStandIn, TURNSTILE_STAND_IN_RENDERED } from "@y-core/forge/testing/turnstile";
import { COPY_BUTTON_ATTRS, TURNSTILE } from "@y-core/forge/ui/contracts";

import { ABSENT_REASON, AUTH_FORGE_DIR, AUTH_FORGE_PRESENT } from "../../../config/auth-forge";
import { AUTH_ORIGIN, SPENT_STEPS } from "./hosts";
import { SEEDED_TOTP_URI, SEEDED_USERS } from "./seeded";
import type { SeededUser } from "./seeded";

const STEP_MS = 30_000;

/** Every spec's `test`: failed with one line when auth-forge is absent, and with Turnstile's widget stood in on each context it opens. */
export const test = base.extend<{ standIn: undefined }>({
  standIn: [
    async ({ context }, use) => {
      if (!AUTH_FORGE_PRESENT) throw new Error(ABSENT_REASON);
      await serveTurnstileStandIn(context);
      await use(undefined);
    },
    { auto: true },
  ],
});

/** Runs `forge` from `root`'s own install in `root`, returning its stdout and throwing on a non-zero exit. */
export function runForge(root: string, args: readonly string[], input = ""): string {
  const run = spawnSync(join(root, "node_modules", ".bin", "forge"), args, { cwd: root, input, encoding: "utf8" });
  if (run.error !== undefined) throw run.error;
  if (run.status !== 0) throw new Error(`forge ${args.join(" ")} exited ${String(run.status)}: ${run.stderr.trim()}`);
  return run.stdout;
}

/** Matches a URL beginning with `prefix`. */
export function startsWith(prefix: string): (url: URL) => boolean {
  return (url) => url.href.startsWith(prefix);
}

let mailboxToken: Promise<string> | undefined;

async function readMailboxToken(): Promise<string> {
  // auth-forge's committed fixture, read from its checkout so the two never disagree.
  const module = (await import(join(AUTH_FORGE_DIR, "src", "app", "secrets.fixtures.ts"))) as { fixtures: { DEV_MAILBOX_TOKEN: string } };
  return module.fixtures.DEV_MAILBOX_TOKEN;
}

async function readMail(page: Page, email: string): Promise<readonly DevMailboxMessage[]> {
  mailboxToken ??= readMailboxToken();
  const res = await page.request.get(`${AUTH_ORIGIN}/__dev/mail`, {
    params: { to: email },
    headers: { authorization: `Bearer ${await mailboxToken}` },
  });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { messages: readonly DevMailboxMessage[] }).messages;
}

async function readNewCode(page: Page, email: string, seen: number): Promise<string> {
  // The code is mailed after the response, so this polls until a message past the `seen` ones arrives; the newest is first.
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const messages = await readMail(page, email);
    const code = messages.length > seen ? /code is (\d{6})/.exec(messages[0]?.text ?? "")?.[1] : undefined;
    if (code !== undefined) return code;
    await new Promise((settle) => setTimeout(settle, 200));
  }
  throw new Error(`readNewCode: no new sign-in code reached ${email}`);
}

/** Clicks `name` once its form's Turnstile widget, if it has one, has rendered. */
export async function submitOnceArmed(page: Page, name: string): Promise<void> {
  const submit = page.getByRole("button", { name, exact: true });
  const form = page.locator("form", { has: submit });
  // Turnstile loads on the form's first focus, and a submission before it renders goes out without a token.
  if ((await form.locator(`[data-ref='${TURNSTILE.widget}']`).count()) > 0)
    await expect(form.locator(`[${TURNSTILE_STAND_IN_RENDERED}="rendered"]`)).toBeAttached();
  await submit.click();
}

/** Fills `label` with `code` and submits the verify page's Verify code. */
export async function confirmCode(page: Page, label: string, code: string): Promise<void> {
  await page.getByLabel(label).fill(code);
  await submitOnceArmed(page, "Verify code");
}

/** Submits `email` on the form `page` shows under `button`, and confirms the code it mails. */
export async function confirmMailedCode(page: Page, email: string, button: string): Promise<void> {
  const seen = (await readMail(page, email)).length;
  await page.getByLabel("Email address").fill(email);
  await submitOnceArmed(page, button);
  await expect(page).toHaveURL(/\/auth\/verify(\?|$)/);
  await confirmCode(page, "Emailed code", await readNewCode(page, email, seen));
}

function readSpentSteps(): Record<string, number> {
  try {
    return JSON.parse(readFileSync(SPENT_STEPS, "utf8")) as Record<string, number>;
  } catch {
    return {};
  }
}

/** A code for the step after the one `email` last spent, waiting until that step is within the one-step drift window ahead of now. */
export async function nextTotpCode(uri: string, email: string): Promise<string> {
  const spent = readSpentSteps();
  const step = Math.max((spent[email] ?? -1) + 1, Math.floor(Date.now() / STEP_MS));
  const early = (step - 1) * STEP_MS - Date.now();
  if (early > 0) await new Promise((settle) => setTimeout(settle, early + 50));
  // On disk, not in memory: Playwright replaces the worker after a failure, and a code is refused as a replay within its step.
  writeFileSync(SPENT_STEPS, JSON.stringify({ ...spent, [email]: step }));
  return (await deriveTotpCodes(uri, step * STEP_MS)).current;
}

/** Enrolls the account just verified: the authenticator app it must hold, then a recovery-code set marked saved, short of its Continue. */
export async function enrollNewAccount(page: Page): Promise<void> {
  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/auth/enroll/totp`));
  await page.getByRole("button", { name: "Set up authenticator app" }).click();
  const secret = (await page.getByRole("button", { name: "Copy key" }).getAttribute(COPY_BUTTON_ATTRS.value)) ?? "";
  // Read a step ahead: enrollment takes this step and verification the next, each within one step of the clock when submitted.
  const codes = await deriveTotpCodes(`otpauth://totp/app?secret=${secret}`, Date.now() + STEP_MS);
  await page.getByLabel("Enter the 6-digit code from the app").fill(codes.previous);
  await submitOnceArmed(page, "Confirm the code");
  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/auth/verify`));
  await confirmCode(page, "Authenticator app code", codes.current);
  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/account/recovery-codes`));
  await page.getByRole("button", { name: "Generate recovery codes" }).click();
  await page.getByLabel("I have saved my recovery codes").check();
}

/** Submits `user`'s sign-in on the auth-forge sign-in form `page` shows: the mailed code, then the seeded authenticator app's. */
export async function submitSignIn(page: Page, user: SeededUser): Promise<void> {
  const { email } = SEEDED_USERS[user];
  await expect(page).toHaveURL(startsWith(`${AUTH_ORIGIN}/auth/signin`));
  await confirmMailedCode(page, email, "Send a code");
  await confirmAppCode(page, email);
}

/** Confirms the seeded authenticator app's code for `email` on the verify page `page` shows. */
export async function confirmAppCode(page: Page, email: string): Promise<void> {
  // The second factor replaces the form in place on the same URL, so this waits for its prompt before filling the field.
  await expect(page.getByText("Open your authenticator app and enter the code it shows")).toBeVisible();
  await confirmCode(page, "Authenticator app code", await nextTotpCode(SEEDED_TOTP_URI, email));
}

/** Signs `user` in as `submitSignIn` does, waiting until the page has left the verify step. */
export async function signIn(page: Page, user: SeededUser): Promise<void> {
  await submitSignIn(page, user);
  await expect(page).not.toHaveURL(/\/auth\/verify(\?|$)/);
}

/** Stops the auth-forge server: every process in the group of the one Playwright started on its origin. */
export function stopAuthForge(): void {
  // Read from `/proc`: busybox has no `lsof -t`.
  const served = readdirSync("/proc")
    .filter((entry) => /^\d+$/.test(entry))
    .find((pid) => {
      try {
        return readFileSync(`/proc/${pid}/cmdline`, "utf8").replaceAll("\0", " ").includes(`--origin ${AUTH_ORIGIN}`);
      } catch {
        return false;
      }
    });
  if (served === undefined) throw new Error(`stopAuthForge: no process serves ${AUTH_ORIGIN}`);
  // `stat`'s fifth field, counted after the parenthesised command name, which may itself hold spaces.
  const group = Number(readFileSync(`/proc/${served}/stat`, "utf8").split(") ")[1]?.split(" ")[2]);
  if (!Number.isInteger(group) || group <= 0) throw new Error(`stopAuthForge: no process group for pid ${served}`);
  process.kill(-group, "SIGTERM");
}
