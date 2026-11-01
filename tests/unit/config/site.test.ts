import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

import { assets, ICON_LINKS } from "@assets";
import { routePaths } from "@y-core/forge/router";
import { type ResolvedSiteConfig, resolveSiteConfig, type SiteConfig, type ZoneRule } from "@y-core/forge/site";

import { SITE_ORIGIN } from "../../../src/app/config";
import * as authRouting from "../../../src/auth/routes"; /* feature:auth */
import * as contactRouting from "../../../src/contact/routes"; /* feature:contact */
import { SERVICE_WORKER_PATH } from "../../../src/model/offline";
import { logsRoutes, routes } from "../../../src/routes";
import * as showcaseRouting from "../../../src/showcase/routes"; /* feature:showcase */
import * as uploadsRouting from "../../../src/uploads/routes"; /* feature:uploads */

type RouteMap = Parameters<typeof routePaths>[0];
type PlanZoneRules = (config: ResolvedSiteConfig) => ReadonlyArray<{ name: string; desired: readonly ZoneRule[] }>;

const SITE_CONFIG = new URL("../../../config/site.config.ts", import.meta.url).href;
const CF_TOOLING = "@y-core/forge/tooling/cf";
const WEBMANIFEST = new URL("../../../public/static/site.webmanifest", import.meta.url);

const site = ((await import(SITE_CONFIG)) as { default: SiteConfig }).default;
const { planZoneRules } = (await import(CF_TOOLING)) as { planZoneRules: PlanZoneRules };
const [firewall, redirect] = planZoneRules(resolveSiteConfig(site));

const HOSTNAME = new URL(SITE_ORIGIN).hostname;
const QUOTED = /"((?:[^"\\]|\\.)*)"/g;

const SLICE_ROUTING: (readonly [string, Record<string, unknown>])[] = [];
SLICE_ROUTING.push(["showcase", showcaseRouting]); /* feature:showcase */
SLICE_ROUTING.push(["contact", contactRouting]); /* feature:contact */
SLICE_ROUTING.push(["uploads", uploadsRouting]); /* feature:uploads */
SLICE_ROUTING.push(["auth", authRouting]); /* feature:auth */

function unquote(literal: string): string {
  return literal.replace(/\\(.)/g, "$1");
}

function quoted(source: string): string[] {
  return [...source.matchAll(QUOTED)].map((match) => unquote(match[1] ?? ""));
}

function allowClauses(rule: ZoneRule): string {
  const head = `(http.host eq "${HOSTNAME}" and not (`;
  if (!rule.expression.startsWith(head) || !rule.expression.endsWith("))")) throw new Error(`unscoped expression: ${rule.expression}`);
  return rule.expression.slice(head.length, -2);
}

function admits(rule: ZoneRule, path: string): boolean {
  const clauses = allowClauses(rule).split(/ or (?=http\.request\.uri\.path in |starts_with\()/);
  const exact = new Set<string>();
  const prefixes: string[] = [];
  for (const clause of clauses) {
    if (clause.startsWith("http.request.uri.path in {") && clause.endsWith("}")) for (const value of quoted(clause)) exact.add(value);
    else if (clause.startsWith("starts_with(http.request.uri.path, ") && clause.endsWith(")")) prefixes.push(...quoted(clause));
    else throw new Error(`unparsed clause: ${clause}`);
  }
  return exact.has(path) || prefixes.some((prefix) => path.startsWith(prefix));
}

function concrete(pattern: string): string {
  return pattern.replace(/:\w+/g, "x1").replace(/\*\w*/g, "a/b");
}

function servedPaths(routing: Record<string, unknown>): string[] {
  return Object.values(routing).flatMap((value) => (typeof value === "string" ? [value] : routePaths(value as RouteMap)));
}

function refusedOf(rule: ZoneRule, paths: readonly string[]): string[] {
  return paths.map(concrete).filter((path) => !admits(rule, path));
}

function allowRule(): ZoneRule {
  const rule = firewall?.desired[0];
  if (rule === undefined) throw new Error("the firewall phase holds no rule");
  return rule;
}

describe("config/site.config.ts zone rules", () => {
  it("emits one managed-challenge firewall rule scoped to the site origin's host and no redirect", () => {
    expect(firewall?.desired).toHaveLength(1);
    expect(allowRule().action).toBe("managed_challenge");
    expect(allowRule().enabled).toBe(true);
    expect(allowRule().expression.startsWith(`(http.host eq "${HOSTNAME}" and not (`)).toBe(true);
    expect(redirect?.desired).toEqual([]);
  });

  it("admits every route of the core route map, on every method", () => {
    const paths = routePaths(routes);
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
  // feature:auth:end

  it("admits the built assets, every icon link, every webmanifest icon and the service worker", () => {
    const manifest = JSON.parse(readFileSync(WEBMANIFEST, "utf-8")) as { icons: ReadonlyArray<{ src: string }> };
    const paths = [
      assets.path("css/main.css"),
      assets.path("js/main.js"),
      assets.path("svg/sprite.svg"),
      ...ICON_LINKS.map((link) => link.href),
      ...manifest.icons.map((icon) => icon.src),
      SERVICE_WORKER_PATH,
    ];
    expect(manifest.icons.length).toBeGreaterThan(0);
    expect(paths.filter((path) => !admits(allowRule(), path))).toEqual([]);
  });

  it("admits the platform's challenge and well-known paths", () => {
    const paths = ["/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1", "/.well-known/security.txt"];
    expect(paths.filter((path) => !admits(allowRule(), path))).toEqual([]);
  });

  it("refuses the development-only log viewer", () => {
    expect(admits(allowRule(), logsRoutes.logs.href())).toBe(false);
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
