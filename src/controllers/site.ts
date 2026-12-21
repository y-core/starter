import { listRoutePaths } from "@y-core/forge/router";
import { defineSiteConfig, renderRobotsTxt, renderSitemapXml, resolveSiteConfig } from "@y-core/forge/site";
import type { ResolvedSiteConfig, RobotsConfig } from "@y-core/forge/site";

import { definePage } from "../app/handlers";
import { routes } from "../routes";

const PLAIN_TEXT = "text/plain; charset=utf-8";
const XML = "application/xml; charset=utf-8";
const DISALLOW_ALL: RobotsConfig = { rules: [{ userAgent: "*", disallow: ["/"] }], sitemap: false };
const ALLOW_ALL: RobotsConfig = { rules: [{ userAgent: "*", allow: ["/"] }], sitemap: true };
const pagePaths = listRoutePaths(routes, { method: "GET" });

/** Resolves the site surface for one origin, refusing every crawler unless `indexable` is set. */
export function resolveSite(pages: readonly string[], origin: string, indexable: boolean): ResolvedSiteConfig {
  return resolveSiteConfig(
    defineSiteConfig({
      origin,
      pages: [...pages],
      robots: indexable ? ALLOW_ALL : DISALLOW_ALL,
      sitemap: { exclude: ["/api/*", routes.offline.href(), routes.robots.href(), routes.sitemap.href()] },
    }),
  );
}

/** The `robots.txt` route, rendered for the configured origin and indexability. */
export const robotsController = definePage(routes.robots, {
  headers: { "content-type": PLAIN_TEXT },
  view: (_c, config) => new Response(renderRobotsTxt(resolveSite(pagePaths, config.site.url.origin, config.site.indexable))),
});

/** The sitemap route, listing the core's static GET pages under the configured origin. */
export const sitemapController = definePage(routes.sitemap, {
  headers: { "content-type": XML },
  view: (_c, config) => new Response(renderSitemapXml(resolveSite(pagePaths, config.site.url.origin, config.site.indexable))),
});
