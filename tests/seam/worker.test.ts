import { describe, expect, it } from "bun:test";

import { assets } from "@assets";
import { createController, get, route } from "@y-core/forge/router";
import {
  readAttribute,
  readAttributeValues,
  buildRequest,
  captureLogs,
  findElement,
  findElements,
  createFakeExecutionContext,
  findTag,
  readInnerMarkup,
} from "@y-core/forge/testing";

import { securityHeaders } from "../../src/app/config";
import { fixtures } from "../../src/app/secrets.fixtures"; /* feature:email */
import type { AppEnv } from "../../src/app/types";
import { routes } from "../../src/routes";
import { createWorker, createWorkerModule } from "../../src/worker";
import { app, worker } from "./app";
import { SITE_ORIGIN, createMinimumEnv } from "./bindings";
import { productionCsp, normalizedCsp } from "./headers";

const minimumEnv = createMinimumEnv();

const NOT_FOUND_HEADING =
  '<h1 data-slot="empty-state-title" class="font-semibold font-serif text-4xl text-balance text-foreground">Page not found</h1>';

describe("the worker module", () => {
  it("exports the fetch entry point", () => {
    expect(typeof worker.fetch).toBe("function");
  });

  it("serves a request through the named app", async () => {
    const res = await worker.fetch(buildRequest("/", { baseUrl: SITE_ORIGIN }), minimumEnv, createFakeExecutionContext());
    expect(res.status).toBe(200);
  });

  it("builds the app once per isolate, from the first request's env", async () => {
    const built: AppEnv[] = [];
    const module = createWorkerModule((env) => (built.push(env), app));
    const first = createMinimumEnv();
    await module.fetch(buildRequest("/", { baseUrl: SITE_ORIGIN }), first, createFakeExecutionContext());
    await module.fetch(buildRequest("/", { baseUrl: SITE_ORIGIN }), createMinimumEnv(), createFakeExecutionContext());

    expect(built).toEqual([first]);
  });
});

describe("GET /", () => {
  it("returns 200 status", async () => {
    const res = await app.request("/", {}, minimumEnv);
    expect(res.status).toBe(200);
  });

  it("returns text/html content-type", async () => {
    const res = await app.request("/", {}, minimumEnv);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
  });

  it("includes the page title", async () => {
    const res = await app.request("/", {}, minimumEnv);
    const text = await res.text();
    expect(findElement(text, "title")).toBe("<title>Forge Studio</title>");
  });

  it("includes a JSON-LD script tag", async () => {
    const res = await app.request("/", {}, minimumEnv);
    const text = await res.text();
    const script = findTag(text, 'type="application/ld+json"');
    expect(readAttribute(script, "nonce")).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(script.replace(/ nonce="[^"]*"/, "")).toBe('<script type="application/ld+json">');
  });

  it("includes required security headers", async () => {
    const res = await app.request("/", {}, minimumEnv);
    expect(normalizedCsp(res)).toBe(productionCsp);
    expect(res.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("includes the hero section", async () => {
    const res = await app.request("/", {}, minimumEnv);
    const hero = findElement(await res.text(), "section", 'id="home"');
    expect(findTag(hero)).toBe(
      '<section id="home" class="mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:px-10 lg:py-24">',
    );
    expect(findElement(hero, "p")).toBe('<p class="text-sm font-semibold tracking-eyebrow text-primary uppercase">Digital Product Studio</p>');
  });
});

describe("GET /* (404 catch-all)", () => {
  it("returns 404 status when ASSETS returns 404", async () => {
    const res = await app.request("/unknown-page", {}, minimumEnv);
    expect(res.status).toBe(404);
  });

  it("renders the 'Page not found' heading", async () => {
    const res = await app.request("/unknown-page", {}, minimumEnv);
    const text = await res.text();
    expect(findElement(text, "h1")).toBe(NOT_FOUND_HEADING);
  });

  it("includes a 'Return home' link pointing to /", async () => {
    const res = await app.request("/unknown-page", {}, minimumEnv);
    const link = findElements(await res.text(), "a", 'data-slot="button"').find((a) => readInnerMarkup(a) === "Return home") ?? "";
    expect(readAttribute(link, "href")).toBe("/");
  });

  it("includes required security headers on the 404 response", async () => {
    const res = await app.request("/unknown-page", {}, minimumEnv);
    expect(normalizedCsp(res)).toBe(productionCsp);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("renders the same page when the ASSETS binding is absent", async () => {
    const res = await app.request("/unknown-page", {}, { ...minimumEnv, ASSETS: undefined } as unknown as AppEnv);
    expect(res.status).toBe(404);
    expect(findElement(await res.text(), "h1")).toBe(NOT_FOUND_HEADING);
  });

  it("refuses a token-less non-GET to an unmatched URL with 403, since the app's CSRF policy covers every path", async () => {
    const res = await app.request("/unknown-page", { method: "PUT" }, minimumEnv);
    expect(res.status).toBe(403);
  });

  // feature:email:begin
  it("answers 404 to GET /__dev/mail bearing DEV_MAILBOX_TOKEN, since only an armed build maps the dev mailbox", async () => {
    const res = await app.request("/__dev/mail", { headers: { authorization: `Bearer ${fixtures.DEV_MAILBOX_TOKEN}` } }, minimumEnv);
    expect(res.status).toBe(404);
  });
  // feature:email:end

  it("never echoes the request path", async () => {
    const res = await app.request("/unknown-page-echo-probe", {}, minimumEnv);
    expect(await res.text()).not.toContain("unknown-page-echo-probe");
  });

  it("answers a wrong method on a registered URL exactly as it answers an unregistered URL, so a prober learns no URL", async () => {
    const mismatch = await app.request(routes.health.href(), { method: "DELETE" }, minimumEnv);
    const unregistered = await app.request("/no-such-url", { method: "DELETE" }, minimumEnv);

    // The per-request CSP nonce is the one byte-level difference a prober can already see on any
    // two responses, so it is normalized out rather than weakening the comparison to a substring.
    const withoutNonce = (html: string) => html.replaceAll(/nonce="[^"]*"/g, 'nonce=""');

    expect(mismatch.status).toBe(403);
    expect(mismatch.status).toBe(unregistered.status);
    expect(mismatch.headers.get("allow")).toBeNull();
    expect(withoutNonce(await mismatch.text())).toBe(withoutNonce(await unregistered.text()));
  });
});

describe("an unhandled error", () => {
  const throwingRouteMap = route({ boom: get("/fixture/boom") });
  const capture = captureLogs();
  const throwingApp = createWorker(securityHeaders, createMinimumEnv(), () => [capture.channel]);
  throwingApp.map(
    throwingRouteMap,
    createController(throwingRouteMap, {
      actions: {
        boom: () => {
          throw new Error("fixture failure");
        },
      },
    }),
  );

  it("renders forge's error page with the app stylesheet and the request id to quote", async () => {
    const res = await throwingApp.request(throwingRouteMap.boom.href(), {}, minimumEnv);
    const body = await res.text();

    expect(res.status).toBe(500);
    expect(readAttributeValues(body, "href", 'rel="stylesheet"')).toEqual([assets.path("css/main.css")]);
    const requestId = res.headers.get("x-request-id");
    expect(requestId?.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, "<uuid>")).toBe("<uuid>");
    expect(findElement(body, "p", 'class="mt-4 text-sm"')).toBe(`<p class="mt-4 text-sm">Reference: ${requestId}</p>`);
  });

  it("logs one Unhandled error, carrying the request id, through the app's channels", async () => {
    const mark = capture.records.length;
    const res = await throwingApp.request(throwingRouteMap.boom.href(), {}, minimumEnv);
    const requestId = res.headers.get("x-request-id");
    const errors = capture.records.slice(mark).filter((record) => record.level === "error");

    const unhandled = errors.filter((record) => record.message === "Unhandled error");
    expect(unhandled).toHaveLength(1);
    expect(unhandled[0]?.data?.requestId).toBe(requestId);
    expect(unhandled[0]?.data?.thrown).toMatchObject({ detail: "fixture failure" });
    expect(
      errors.filter((record) => record.message === "request.completed").map((record) => [record.data?.status, record.data?.requestId]),
    ).toEqual([[500, requestId]]);
  });
});

// After the chain rather than in a group (`UPGRADING.md` §6a), so this is the one spec that sees it.
describe("CORS on /api/*", () => {
  const preflight = (origin: string) =>
    app.request("/api/contact", { method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": "POST" } }, minimumEnv);

  it("answers a preflight from the site's origin with 204, allowing that origin", async () => {
    const res = await preflight(SITE_ORIGIN);

    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(SITE_ORIGIN);
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
  });

  it("allows no other origin", async () => {
    const res = await preflight("https://evil.com");

    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});
