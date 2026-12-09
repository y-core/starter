import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

import { assets, ICON_LINKS } from "@assets";
import { listRoutePaths } from "@y-core/forge/router";
import { buildAllowRule, buildRedirectRule, EXPRESSION_MAX_CHARS, resolveSiteConfig, SITE_FILES } from "@y-core/forge/site";
import type { ResolvedZoneConfig, SiteConfig, ZoneRule } from "@y-core/forge/site";
import { matchesAllowExpression } from "@y-core/forge/testing/zone";

import * as authRouting from "../../src/auth/routes"; /* feature:auth */
import * as contactRouting from "../../src/contact/routes"; /* feature:contact */
import { routes } from "../../src/routes";
import * as showcaseRouting from "../../src/showcase/routes"; /* feature:showcase */

type RouteMap = Parameters<typeof listRoutePaths>[0];

const SITE_CONFIG = new URL("../../config/site.config.ts", import.meta.url).href;
const WEBMANIFEST = new URL("../../public/static/site.webmanifest", import.meta.url);

const site = ((await import(SITE_CONFIG)) as { default: SiteConfig }).default;
const zone = resolveSiteConfig(site).zone;
if (zone === null) throw new Error("config/site.config.ts declares no zone block");

function plannedAllowRules({ apex, allow }: ResolvedZoneConfig): ZoneRule[] {
  if (allow === undefined) return [];
  const surface = { apex, paths: allow.paths, prefixes: allow.prefixes ?? [], files: [...(allow.files ?? []), ...SITE_FILES] };
  return [buildAllowRule(surface, { action: allow.action, ...(allow.description === undefined ? {} : { description: allow.description }) })];
}

function plannedRedirectRules({ apex, redirect }: ResolvedZoneConfig): ZoneRule[] {
  if (redirect === undefined) return [];
  return [buildRedirectRule({ from: redirect.from, apex, ...(redirect.statusCode === undefined ? {} : { statusCode: redirect.statusCode }) })];
}

const firewall = { desired: plannedAllowRules(zone) };
const redirect = { desired: plannedRedirectRules(zone) };

const HOSTNAME = "forge-starter.workers.dev";

const SLICE_ROUTING: (readonly [string, Record<string, unknown>])[] = [];
SLICE_ROUTING.push(["showcase", showcaseRouting]); /* feature:showcase */
SLICE_ROUTING.push(["contact", contactRouting]); /* feature:contact */
SLICE_ROUTING.push(["auth", authRouting]); /* feature:auth */

function allowClauses(rule: ZoneRule): string {
  const head = `(http.host eq "${HOSTNAME}" and not (`;
  if (!rule.expression.startsWith(head) || !rule.expression.endsWith("))")) throw new Error(`unscoped expression: ${rule.expression}`);
  return rule.expression.slice(head.length, -2);
}

function admits(rule: ZoneRule, path: string): boolean {
  return matchesAllowExpression(allowClauses(rule), path);
}

function concrete(pattern: string): string {
  return pattern.replace(/[()]/g, "").replace(/:\w+/g, "x1").replace(/\*\w*/g, "a/b");
}

function servedPaths(routing: Record<string, unknown>): string[] {
  return Object.values(routing).flatMap((value) => (typeof value === "string" ? [value] : listRoutePaths(value as RouteMap)));
}

function refusedOf(rule: ZoneRule, paths: readonly string[]): string[] {
  return paths.map(concrete).filter((path) => !admits(rule, path));
}

function allowRule(): ZoneRule {
  const rule = firewall.desired[0];
  if (rule === undefined) throw new Error("the firewall phase holds no rule");
  return rule;
}

describe("config/site.config.ts zone rules", () => {
  it("emits one managed-challenge firewall rule scoped to the site origin's host and no redirect", () => {
    expect(firewall.desired).toHaveLength(1);
    expect(allowRule().action).toBe("managed_challenge");
    expect(allowRule().enabled).toBe(true);
    expect(allowRule().expression.startsWith(`(http.host eq "${HOSTNAME}" and not (`)).toBe(true);
    expect(redirect.desired).toEqual([]);
  });

  it("keeps the allow expression within Cloudflare's per-rule length limit", () => {
    expect(allowRule().expression.length).toBeLessThanOrEqual(EXPRESSION_MAX_CHARS);
  });

  it("admits every route of the core route map, on every method", () => {
    const paths = listRoutePaths(routes);
    expect(paths.length).toBeGreaterThan(0);
    expect(refusedOf(allowRule(), paths)).toEqual([]);
  });

  for (const [slice, routing] of SLICE_ROUTING) {
    it(`admits every path exported by the ${slice} slice's routes module`, () => {
      const paths = servedPaths(routing);
      expect(paths.length).toBeGreaterThan(0);
      expect(refusedOf(allowRule(), paths)).toEqual([]);
    });
  }
  // feature:auth:begin

  it("admits a concrete id under each dynamic account and admin pattern", () => {
    const paths = ["/account/passkeys/x1", "/admin/users/x1/edit", "/admin/users/x1/factors/reset"];
    expect(paths.filter((path) => !admits(allowRule(), path))).toEqual([]);
  });

  it("refuses an admin user path deeper than any route, one with no id, and one with an empty id", () => {
    const paths = ["/admin/users/1/unknown/deep", "/admin/users/", "/admin/users//edit"];
    expect(paths.filter((path) => admits(allowRule(), path))).toEqual([]);
  });
  // feature:auth:end

  it("admits the built assets, every icon link, every webmanifest icon and the service worker", () => {
    const manifest = JSON.parse(readFileSync(WEBMANIFEST, "utf-8")) as { icons: ReadonlyArray<{ src: string }> };
    const paths = [
      assets.path("css/main.css"),
      assets.path("js/main.js"),
      assets.path("svg/sprite.svg"),
      ...ICON_LINKS.map((link) => link.href),
      ...manifest.icons.map((icon) => icon.src),
      "/sw.js",
    ];
    expect(manifest.icons.length).toBeGreaterThan(0);
    expect(paths.filter((path) => !admits(allowRule(), path))).toEqual([]);
  });

  it("serves the built assets under /assets/, which the zone admits", () => {
    const stylesheet = assets.path("css/main.css");
    expect(stylesheet.startsWith("/assets/")).toBe(true);
    expect(admits(allowRule(), stylesheet)).toBe(true);
  });

  it("admits any file under /assets/, built or not, since the prefix is admitted whole", () => {
    expect(admits(allowRule(), "/assets/js/chunk-0a1b2c3d.js")).toBe(true);
  });

  it("refuses a path that only begins with the letters of the asset prefix", () => {
    expect(admits(allowRule(), "/assets-backup/db.sql")).toBe(false);
  });

  it("refuses the bare asset prefix, which names no file", () => {
    expect(admits(allowRule(), "/assets")).toBe(false);
  });

  it("admits the platform's challenge and well-known paths", () => {
    const paths = ["/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1", "/.well-known/security.txt"];
    expect(paths.filter((path) => !admits(allowRule(), path))).toEqual([]);
  });

  it("refuses the development-only log viewer", () => {
    expect(admits(allowRule(), "/logs")).toBe(false);
  });

  it("refuses the bare admin path no route serves", () => {
    expect(admits(allowRule(), "/admin")).toBe(false);
  });

  it("refuses a probed WordPress login", () => {
    expect(admits(allowRule(), "/wp-login.php")).toBe(false);
  });

  it("refuses a probed dotenv file", () => {
    expect(admits(allowRule(), "/.env")).toBe(false);
  });
});
