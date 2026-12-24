import { expect, test } from "@playwright/test";
import { CSRF_FIELD_DEFAULT } from "@y-core/forge/testing/form";
import { serveWorker } from "@y-core/forge/testing/harness";
import type { ServedWorker } from "@y-core/forge/testing/harness";
import { findTag, readAttribute } from "@y-core/forge/testing/markup";

import { fixtures } from "../../../src/app/secrets.fixtures";
import { APP, SERVED } from "../companions";

const VALID = {
  name: "Jane Example",
  email: "jane@example.com",
  phone: "+1 555 012 3456",
  message: "I would like help building a digital product.",
};

const BOT_GUARD_WARN = "Submission refused by a bot guard";

const SUCCESS_FRAGMENT =
  '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-success)] [--tone-fg:var(--color-success-foreground)] [--tone-text:var(--color-success-text)] [--tone-soft:var(--color-status-success-subtle)] [--tone-soft-fg:var(--color-status-success-subtle-foreground)] [--tone-soft-border:var(--color-status-success-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-success><p>Thanks. We&#39;ll review your note and get back to you soon.</p></div>';

let served: ServedWorker;

test.beforeAll(async () => {
  test.setTimeout(200_000);
  served = await serveWorker({ config: "./wrangler.jsonc", dev: true, ...SERVED });
});

test.afterAll(async () => {
  await served?.harness.close();
});

function logMark(): number {
  return served.harness.getLogs().length;
}

async function token(): Promise<string> {
  const html = await served.fetchWorker(APP, "/").then((res) => res.text());
  const value = readAttribute(findTag(html, `name="${CSRF_FIELD_DEFAULT}"`), "value");
  if (value === "") throw new Error("contact fixture: the home page rendered no CSRF token");
  return value;
}

function refusedFields(body: string): string[] {
  return [...body.matchAll(/<li>([^<]*)<\/li>/g)].map(([, field]) => field ?? "");
}

async function post(fields: Record<string, string>, ip: string): Promise<Response> {
  return served.fetchWorker(APP, "/api/contact", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "HX-Request": "true",
      Origin: served.origin,
      "CF-Connecting-IP": ip,
      "X-CSRF-Token": await token(),
    },
    body: new URLSearchParams(fields).toString(),
  });
}

async function mailboxSubjects(to: string): Promise<string[]> {
  const res = await served.fetchWorker(APP, `/__dev/mail?to=${encodeURIComponent(to)}`, {
    headers: { authorization: `Bearer ${fixtures.DEV_MAILBOX_TOKEN}` },
  });
  const { messages } = (await res.json()) as { messages: { subject: string }[] };
  return messages.map((message) => message.subject);
}

async function logsSince(mark: number): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  return served.harness
    .getLogs()
    .slice(mark)
    .map((log) => log.message)
    .join("\n");
}

test.describe("POST /api/contact under workerd", () => {
  test("passes every guard for a valid submission and keeps the enquiry in the dev mailbox", async () => {
    const mark = logMark();

    const res = await post({ ...VALID, "cf-turnstile-response": "any-string" }, "10.0.0.1");

    expect(res.status).toBe(200);
    expect(await res.text()).toBe(SUCCESS_FRAGMENT);
    expect(await logsSince(mark)).not.toContain(BOT_GUARD_WARN);
    await expect.poll(() => mailboxSubjects("hello@yourdomain.com")).toContain("Enquiry from Jane Example");
  });

  test("names the field that failed, not the first the schema declares", async () => {
    const res = await post({ ...VALID, email: "not-an-email", "cf-turnstile-response": "any-string" }, "10.0.0.2");

    expect(res.status).toBe(422);
    expect(refusedFields(await res.text())).toEqual(["email"]);
  });

  test("refuses a submission carrying no Turnstile token, and says so in the log", async () => {
    const mark = logMark();

    const res = await post(VALID, "10.0.0.5");

    expect(res.status).toBe(422);
    expect(refusedFields(await res.text())).toEqual(["name"]);
    expect(await logsSince(mark)).toContain(BOT_GUARD_WARN);
  });
});
