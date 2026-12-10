import { expect, test } from "@playwright/test";
import { serveWorker } from "@y-core/forge/testing/harness";
import type { ServedWorker } from "@y-core/forge/testing/harness";
import { findElement } from "@y-core/forge/testing/markup";

import { WIDGET_ORIGINS } from "../env";
import { COMPANIONS } from "./companions";

const LOGS_PATH = "/logs";

const HSTS = "max-age=63072000; includeSubDomains; preload";

let served: ServedWorker;

test.beforeAll(async () => {
  test.setTimeout(200_000);
  // Every secret is the committed fixture, Turnstile's published always-pass testing secret included, which this armed build accepts.
  served = await serveWorker({ config: "./wrangler.jsonc", dev: true, with: COMPANIONS });
});

test.afterAll(async () => {
  await served?.harness.close();
});

function get(path: string, ip: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${served.origin}${path}`, { headers: { "CF-Connecting-IP": ip, ...headers } });
}

function directive(csp: string, name: string): string[] {
  const found = csp.split(";").find((part) => part.trim().startsWith(`${name} `));
  return found === undefined ? [] : found.trim().split(/\s+/).slice(1);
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
    const scriptSrc = directive(res.headers.get("content-security-policy") ?? "", "script-src").map((source) =>
      source.replace(/^'nonce-[^']+'$/, "'nonce-N'"),
    );
    expect(scriptSrc).toEqual(["'self'", "'nonce-N'", ...WIDGET_ORIGINS, ...scriptSrc.filter((source) => source.startsWith("'sha256-"))]);
  });

  test("answers an htmx partial request with the log table's body alone", async () => {
    const res = await get(LOGS_PATH, "10.1.0.4", { "HX-Request": "true", "HX-Request-Type": "partial" });
    const body = await res.text();

    expect(res.status).toBe(200);
    expect(body).toBe(findElement(body, "tbody", 'id="log-tbody"'));
  });

  test("answers an htmx request that does not ask for a partial with the whole page", async () => {
    const res = await get(LOGS_PATH, "10.1.0.5", { "HX-Request": "true", "HX-Request-Type": "full" });

    expect((await res.text()).startsWith("<!DOCTYPE html>")).toBe(true);
  });
});

test.describe("the navbar of a `forge cf dev` build", () => {
  test("links the log viewer from the bar", async () => {
    const nav = findElement(await (await get("/", "10.1.0.6")).text(), "nav", 'aria-label="Primary"');

    expect(/<a\b[^>]*href="\/logs"[^>]*>([^<]*)<\/a>/.exec(nav)?.[1]).toBe("Logs");
  });
});
