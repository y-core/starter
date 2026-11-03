import { describe, expect, it } from "bun:test";

import type { AppEnv } from "../../src/app/types";
import { app } from "../../src/worker";
import { CONFIG_ENV } from "../env";
import { createTestBindings } from "./bindings";

const SITE_ORIGIN = "https://example.com";

const MOCK_ASSETS = { fetch: async () => new Response("", { status: 200 }) };

const MINIMUM_ENV = { ASSETS: MOCK_ASSETS, SITE_ORIGIN, ...CONFIG_ENV, ...createTestBindings() } as unknown as AppEnv;

function envWith(overrides: Record<string, string>): AppEnv {
  return { ...MINIMUM_ENV, ...overrides } as unknown as AppEnv;
}

const DISALLOW_ALL = "User-agent: *\nDisallow: /\n";

function allowAll(origin: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
}

function urlset(...locs: string[]): string {
  const urls = locs.map((loc) => `  <url>\n    <loc>${loc}</loc>\n  </url>\n`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}</urlset>\n`;
}

describe("GET /robots.txt", () => {
  it("refuses every crawler by default, as plain text", async () => {
    const res = await app.request("/robots.txt", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(await res.text()).toBe(DISALLOW_ALL);
  });

  it('admits every crawler and advertises the sitemap when SITE_INDEXABLE is "true"', async () => {
    const res = await app.request("/robots.txt", {}, envWith({ SITE_INDEXABLE: "true" }));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(allowAll(SITE_ORIGIN));
  });

  it('stays closed when SITE_INDEXABLE is "false"', async () => {
    const res = await app.request("/robots.txt", {}, envWith({ SITE_INDEXABLE: "false" }));
    expect(await res.text()).toBe(DISALLOW_ALL);
  });

  it('stays closed when SITE_INDEXABLE is "1"', async () => {
    const res = await app.request("/robots.txt", {}, envWith({ SITE_INDEXABLE: "1" }));
    expect(await res.text()).toBe(DISALLOW_ALL);
  });

  it('stays closed when SITE_INDEXABLE is "TRUE"', async () => {
    const res = await app.request("/robots.txt", {}, envWith({ SITE_INDEXABLE: "TRUE" }));
    expect(await res.text()).toBe(DISALLOW_ALL);
  });

  it("names the configured origin in its Sitemap directive", async () => {
    const res = await app.request("/robots.txt", {}, envWith({ SITE_ORIGIN: "https://forge.example.org", SITE_INDEXABLE: "true" }));
    expect(await res.text()).toBe(allowAll("https://forge.example.org"));
  });

  it("carries the global chain's nosniff header", async () => {
    const res = await app.request("/robots.txt", {}, MINIMUM_ENV);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("GET /sitemap.xml", () => {
  it("lists only the home page, leaving out the API, the offline page and both site files, as XML", async () => {
    const res = await app.request("/sitemap.xml", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/xml; charset=utf-8");
    expect(await res.text()).toBe(urlset("https://example.com/"));
  });

  it("locates every URL under the configured origin", async () => {
    const res = await app.request("/sitemap.xml", {}, envWith({ SITE_ORIGIN: "https://forge.example.org" }));
    expect(await res.text()).toBe(urlset("https://forge.example.org/"));
  });

  it("is unchanged by indexability", async () => {
    const res = await app.request("/sitemap.xml", {}, envWith({ SITE_INDEXABLE: "true" }));
    expect(await res.text()).toBe(urlset("https://example.com/"));
  });
});
