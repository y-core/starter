import { describe, expect, it } from "bun:test";

import { renderRobotsTxt, renderSitemapXml } from "@y-core/forge/site";

import { resolveSite } from "../../src/controllers/site";

const ORIGIN = "https://example.com";

const PAGES = ["/about", "/", "/posts/:id", "/files/*path", "/api/health", "/robots.txt", "/sitemap.xml", "/about"];

describe("resolveSite — sitemap", () => {
  it("keeps the static pages once each in path order, dropping dynamic, wildcard, API and site-file paths", () => {
    expect(renderSitemapXml(resolveSite(PAGES, ORIGIN, false))).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        "  <url>\n    <loc>https://example.com/</loc>\n  </url>\n" +
        "  <url>\n    <loc>https://example.com/about</loc>\n  </url>\n" +
        "</urlset>\n",
    );
  });
});

describe("resolveSite — robots", () => {
  it("disallows every path for every agent and omits the sitemap when not indexable", () => {
    expect(renderRobotsTxt(resolveSite(PAGES, ORIGIN, false))).toBe("User-agent: *\nDisallow: /\n");
  });

  it("allows every path for every agent and advertises the sitemap when indexable", () => {
    expect(renderRobotsTxt(resolveSite(PAGES, ORIGIN, true))).toBe("User-agent: *\nAllow: /\n\nSitemap: https://example.com/sitemap.xml\n");
  });
});
