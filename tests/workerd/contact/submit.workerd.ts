/** The deployed chain inside workerd, calling the real siteverify the seam suite stubs out. */
import { expect, test } from "@playwright/test";
import { CSRF_FIELD_DEFAULT } from "@y-core/forge/testing/form";
import { serveWorker } from "@y-core/forge/testing/harness";
import type { ServedWorker } from "@y-core/forge/testing/harness";

import { TURNSTILE_TESTING_ENV } from "../../env";

const VALID = {
  name: "Jane Example",
  email: "jane@example.com",
  phone: "+1 555 012 3456",
  message: "I would like help building a digital product.",
};

const BOT_GUARD_WARN = "Submission refused by a bot guard";

// The email API is reached for real and refuses the placeholder key, so a submission that clears
// every guard ends here rather than at the success fragment.
const EXPECTED_DELIVERY_ERROR =
  '<div class="rounded-2xl border border-status-danger-border bg-status-danger-subtle px-4 py-3 text-sm text-status-danger-subtle-foreground" data-announce-failure="Something went wrong. Please try again or contact us directly."><p>Something went wrong. Please try again or contact us directly.</p></div>';

let served: ServedWorker;

test.beforeAll(async () => {
  test.setTimeout(200_000);
  served = await serveWorker({ config: "./wrangler.jsonc", dev: true, vars: TURNSTILE_TESTING_ENV });
});

test.afterAll(async () => {
  await served?.harness.close();
});

/** How many log records the Worker has written so far, the mark `logsSince` reads from. */
function logMark(): number {
  return served.harness.getLogs().length;
}

/** A CSRF token minted for `/api/contact`, read off the page that renders the form. */
async function token(): Promise<string> {
  const html = await fetch(`${served.origin}/`).then((res) => res.text());
  const match = html.match(new RegExp(`name="${CSRF_FIELD_DEFAULT}" value="([^"]*)"`));
  if (match?.[1] === undefined) throw new Error("contact fixture: the home page rendered no CSRF token");
  return match[1];
}

/** The field names the 422 fragment lists, which `abortEarly` holds to one. */
function refusedFields(body: string): string[] {
  return [...body.matchAll(/<li>([^<]*)<\/li>/g)].map(([, field]) => field ?? "");
}

// One IP per case: `wrangler.jsonc` declares a 5-per-60s rate limit keyed by `CF-Connecting-IP`, so
// cases sharing one would start failing with 429 as the suite grows.
async function post(fields: Record<string, string>, ip: string): Promise<Response> {
  return fetch(`${served.origin}/api/contact`, {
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

/** Everything the Worker logged since `mark`, once its log stream has had a turn to flush. */
async function logsSince(mark: number): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  return served.harness
    .getLogs()
    .slice(mark)
    .map((log) => log.message)
    .join("\n");
}

test.describe("POST /api/contact under workerd", () => {
  test("passes every guard for a valid submission, reaching the delivery step", async () => {
    const mark = logMark();

    const res = await post({ ...VALID, "cf-turnstile-response": "any-string" }, "10.0.0.1");

    expect(res.status).toBe(500);
    expect(await res.text()).toBe(EXPECTED_DELIVERY_ERROR);
    expect(await logsSince(mark)).not.toContain(BOT_GUARD_WARN);
  });

  test("names the field that failed, not the first the schema declares", async () => {
    const res = await post({ ...VALID, email: "not-an-email", "cf-turnstile-response": "any-string" }, "10.0.0.2");

    expect(res.status).toBe(422);
    expect(refusedFields(await res.text())).toEqual(["email"]);
  });

  // A tripped guard answers a 422 naming the schema's first field, indistinguishable on the response
  // alone from a wrong `name` — the warn line is the only thing telling the two apart.
  test("refuses a submission carrying no Turnstile token, and says so in the log", async () => {
    const mark = logMark();

    const res = await post(VALID, "10.0.0.5");

    expect(res.status).toBe(422);
    expect(refusedFields(await res.text())).toEqual(["name"]);
    expect(await logsSince(mark)).toContain(BOT_GUARD_WARN);
  });
});
