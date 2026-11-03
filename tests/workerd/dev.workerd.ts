/** What a `forge cf dev` build adds to the app, served armed inside workerd: the CSP hash, the log viewer, its bar link and the revealing notifier. */
import { expect, test } from "@playwright/test";
import { CSRF_FIELD_DEFAULT } from "@y-core/forge/testing/form"; // feature:auth
import { type ServedWorker, serveWorker } from "@y-core/forge/testing/harness";

import type { AppEnv } from "../../src/app/types";
import { CONFIG_ENV } from "../env";
import { TURNSTILE_TESTING_ENV } from "../env"; // feature:auth

const LOGS_PATH = "/logs";

const HSTS = "max-age=63072000; includeSubDomains; preload";

const VARS: Record<string, string> = { ...CONFIG_ENV };
Object.assign(VARS, TURNSTILE_TESTING_ENV); // feature:auth

let served: ServedWorker;

test.beforeAll(async () => {
  test.setTimeout(200_000);
  served = await serveWorker({ config: "./wrangler.jsonc", dev: true, vars: VARS });
});

test.afterAll(async () => {
  await served?.harness.close();
});

/** `path` fetched from the armed Worker as `ip`, a distinct caller per case so no case spends another's rate-limit budget. */
function get(path: string, ip: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${served.origin}${path}`, { headers: { "CF-Connecting-IP": ip, ...headers } });
}

/** The sources one CSP directive lists. */
function directive(csp: string, name: string): string[] {
  const found = csp.split(";").find((part) => part.trim().startsWith(`${name} `));
  return found === undefined ? [] : found.trim().split(/\s+/).slice(1);
}

/** The first element `tag` whose opening tag carries `attribute`, children included. */
function element(html: string, tag: string, attribute: string): string {
  return new RegExp(`<${tag}\\b[^>]*${attribute}[^>]*>[\\s\\S]*?</${tag}>`).exec(html)?.[0] ?? "";
}

test.describe("the CSP of a `forge cf dev` build", () => {
  test("admits exactly one inline script by its SHA-256 hash, the live-reload one", async () => {
    const res = await get("/api/health", "10.1.0.1");
    const hashes = directive(res.headers.get("content-security-policy") ?? "", "script-src").filter((source) => source.startsWith("'sha256-"));

    expect(hashes).toHaveLength(1);
    expect(hashes[0]).toMatch(/^'sha256-[A-Za-z0-9+/]{43}='$/);
  });
});

test.describe("GET /logs on a `forge cf dev` build", () => {
  test("serves the viewer inside the app's Layout, under the page's own title", async () => {
    const res = await get(LOGS_PATH, "10.1.0.2");
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(/<title>[^<]*<\/title>/.exec(html)?.[0]).toBe("<title>Logs — Forge Studio</title>");
    expect(/<h1\b[^>]*>([^<]*)<\/h1>/.exec(html)?.[1]).toBe("Request Log");
    expect(/<[^>]*data-scope="theme"[^>]*>/.test(html)).toBe(true);
  });

  test("carries the app's security headers onto the viewer", async () => {
    const res = await get(LOGS_PATH, "10.1.0.3");

    expect(res.headers.get("strict-transport-security")).toBe(HSTS);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(directive(res.headers.get("content-security-policy") ?? "", "script-src")).toContain("'self'");
  });

  test("answers an htmx partial request with the log table's body alone", async () => {
    const res = await get(LOGS_PATH, "10.1.0.4", { "HX-Request": "true", "HX-Request-Type": "partial" });
    const body = await res.text();

    expect(res.status).toBe(200);
    expect(body).toBe(element(body, "tbody", 'id="log-tbody"'));
  });

  test("answers an htmx request that does not ask for a partial with the whole page", async () => {
    const res = await get(LOGS_PATH, "10.1.0.5", { "HX-Request": "true", "HX-Request-Type": "full" });

    expect((await res.text()).startsWith("<!DOCTYPE html>")).toBe(true);
  });
});

test.describe("the navbar of a `forge cf dev` build", () => {
  test("links the log viewer from the bar", async () => {
    const nav = element(await (await get("/", "10.1.0.6")).text(), "nav", 'aria-label="Primary"');

    expect(/<a\b[^>]*href="\/logs"[^>]*>([^<]*)<\/a>/.exec(nav)?.[1]).toBe("Logs");
  });
});
// feature:auth:begin

const SIGNIN_PATH = "/auth/signin";

const ACCOUNT_EMAIL = "ada@example.com";

/** One string field of an object workerd logged in node's inspect format, colours stripped. */
function loggedField(line: string, name: string): string | undefined {
  // oxlint-disable-next-line no-control-regex -- the ANSI escape is the colour code being stripped.
  const plain = line.replace(/\u001b\[[0-9;]*m/g, "");
  return new RegExp(`^\\s*${name}: '([^']*)',?$`, "m").exec(plain)?.[1];
}

/** The notifier's lines logged since `mark`, waited for because it runs in the work the sign-in hands to `waitUntil`. */
async function notifierLinesSince(mark: number): Promise<string[]> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const lines = served.harness
      .getLogs()
      .slice(mark)
      .map((log) => log.message)
      .filter((message) => message.startsWith("auth.notify"));
    if (lines.length > 0 || Date.now() > deadline) return lines;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

test.describe("the sign-in notifier of a `forge cf dev` build", () => {
  test.beforeAll(async () => {
    const worker = served.harness.getWorker();
    await worker.applyD1Migrations("DB");
    const { DB } = (await worker.getEnv()) as unknown as AppEnv;
    const now = Date.now();
    await DB.prepare(
      "INSERT INTO auth_users (id, email, email_key, email_verified_at, is_admin, created_at, updated_at) VALUES (unhex(?), ?, ?, ?, 0, ?, ?)",
    )
      .bind("01890a5dac96774bbcceb302099a8057", ACCOUNT_EMAIL, ACCOUNT_EMAIL, now, now, now)
      .run();
  });

  test("writes the address a code was sent to and the code itself", async () => {
    const ip = "10.1.0.7";
    const page = await get(SIGNIN_PATH, ip);
    const cookie = (page.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const token = new RegExp(`name="${CSRF_FIELD_DEFAULT}" value="([^"]*)"`).exec(await page.text())?.[1] ?? "";
    const mark = served.harness.getLogs().length;

    const res = await fetch(`${served.origin}${SIGNIN_PATH}`, {
      method: "POST",
      redirect: "manual",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        Origin: served.origin,
        "Sec-Fetch-Site": "same-origin",
        "CF-Connecting-IP": ip,
        cookie,
      },
      body: new URLSearchParams({ email: ACCOUNT_EMAIL, [CSRF_FIELD_DEFAULT]: token, "cf-turnstile-response": "a-solved-widget" }).toString(),
    });
    const notified = await notifierLinesSince(mark);

    expect(res.status).toBe(303);
    expect(notified).toHaveLength(1);
    expect(loggedField(notified[0] ?? "", "to")).toBe(ACCOUNT_EMAIL);
    expect(loggedField(notified[0] ?? "", "code")).toMatch(/^\d{6}$/);
  });
});
// feature:auth:end
