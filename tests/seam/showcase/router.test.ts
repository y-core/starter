/** The showcase slice as mounted on this app: its reachability, this app's headers on it, and its nav entry. */
import { describe, expect, it } from "bun:test";

import { routePaths } from "@y-core/forge/router";
import { attrOf, elementOf, fakeD1, fakeKV, innerOf, tagOf } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { showcaseRouteMap } from "../../../src/showcase/routes";
import { app } from "../../../src/worker";
import { CONFIG_ENV } from "../../env";

const MINIMUM_ENV = {
  ASSETS: { fetch: async () => new Response("", { status: 200 }) },
  SITE_ORIGIN: "https://example.com",
  ...CONFIG_ENV,
  AUTH_KV: fakeKV(),
  DB: fakeD1(),
} as unknown as AppEnv;

describe("the showcase mount", () => {
  it("routes every GET path the slice declares, so one declared and never mounted fails here", async () => {
    for (const path of routePaths(showcaseRouteMap, { method: "GET" })) {
      const { status } = await app.request(path, {}, MINIMUM_ENV);
      expect([path, status === 404]).toEqual([path, false]);
    }
  });

  it("routes every POST path the slice declares", async () => {
    for (const path of routePaths(showcaseRouteMap, { method: "POST" })) {
      const { status } = await app.request(path, { method: "POST" }, MINIMUM_ENV);
      expect([path, status === 404]).toEqual([path, false]);
    }
  });

  it("answers the catalog page itself, so the sweeps above are not passing on refusals alone", async () => {
    expect((await app.request("/showcase/ui", {}, MINIMUM_ENV)).status).toBe(200);
  });

  it("carries this app's security headers onto a mounted page, which the slice inherits and does not set", async () => {
    const res = await app.request("/showcase/ui", {}, MINIMUM_ENV);

    expect(res.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("carries this app's security headers onto a refusal, not only onto a page that answered", async () => {
    const res = await app.request(
      "https://example.com/showcase/ui/api/turnstile-verify",
      { method: "POST", body: "email=ada@example.com", headers: { "Content-Type": "text/plain", "Sec-Fetch-Site": "same-origin" } },
      MINIMUM_ENV,
    );

    expect(res.status).toBe(415);
    expect(res.headers.get("strict-transport-security")).toBe("max-age=63072000; includeSubDomains; preload");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });
});

/** The bar without the collapsed disclosure twins, innermost first, so each entry is read once in its desktop order. */
function withoutDisclosures(nav: string): string {
  const innermost = /<details[^>]*data-slot="navbar-disclosure"[^>]*>(?:(?!<details)[\s\S])*?<\/details>/g;
  let rest = nav;
  while (innermost.test(rest)) rest = rest.replace(innermost, "");
  return rest;
}

function barLabels(html: string): string[] {
  const nav = withoutDisclosures(elementOf(html, "nav", 'aria-label="Primary"'));
  return [...nav.matchAll(/data-slot="(?:menu-trigger|navbar-link)"[^>]*>\s*(?:<span>)?([^<]*)/g)].map(([, label = ""]) => label);
}

/** The `<div>` whose open tag carries `selector`, through its matching close rather than the first nested one. */
function divOf(html: string, selector: string): string {
  const start = html.indexOf(tagOf(html, selector));
  const tags = /<div[\s>]|<\/div>/g;
  tags.lastIndex = start;
  let depth = 0;
  for (let match = tags.exec(html); match !== null; match = tags.exec(html)) {
    depth += match[0] === "</div>" ? -1 : 1;
    if (depth === 0) return html.slice(start, tags.lastIndex);
  }
  return "";
}

const SUBMENU_TRIGGER = /<button[^>]*data-slot="menu-submenu-trigger"[^>]*>[\s\S]*?<\/button>/g;

function showcasePopup(html: string): string {
  return divOf(html, `id="${attrOf(html, "commandfor", 'data-slot="menu-trigger"')}"`);
}

describe("the showcase nav entry", () => {
  it("leads the bar with the Forge Showcase menu, and the production bar carries no Logs entry", async () => {
    const labels = barLabels(await (await app.request("/", {}, MINIMUM_ENV)).text());

    expect(labels[0]).toBe("Forge Showcase");
    expect(labels.filter((label) => label === "Logs")).toEqual([]);
  });

  it("nests UI then Render submenus inside the Forge Showcase menu", async () => {
    const text = await (await app.request("/", {}, MINIMUM_ENV)).text();
    const triggers = [...showcasePopup(text).matchAll(SUBMENU_TRIGGER)].map(([button]) => innerOf(elementOf(button, "span")));

    expect(triggers).toEqual(["UI", "Render"]);
  });

  it("offers Components and Theme customiser under UI, resolving to the catalog and the customiser", async () => {
    const text = await (await app.request("/", {}, MINIMUM_ENV)).text();
    const ui = divOf(text, `id="${attrOf(text, "commandfor", 'data-slot="menu-submenu-trigger"')}"`);
    const items = [...ui.matchAll(/<a [^>]*data-slot="menu-link-item"[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map(([, href, label]) => ({
      href,
      label,
    }));

    expect(items).toEqual([
      { href: "/showcase/ui", label: "Components" },
      { href: "/showcase/ui/theme", label: "Theme customiser" },
    ]);
    // Once in the menu popup and once in its collapsed disclosure twin.
    expect(text.split('href="/showcase/ui"').length).toBe(3);
    expect(text.split('href="/showcase/ui/theme"').length).toBe(3);
  });

  it("offers Markdown then the PDF invoice under Render, resolving to /showcase/markdown and /showcase/pdf", async () => {
    const text = await (await app.request("/", {}, MINIMUM_ENV)).text();
    const render = [...showcasePopup(text).matchAll(SUBMENU_TRIGGER)].find(([button]) => innerOf(elementOf(button, "span")) === "Render");
    const submenu = divOf(text, `id="${attrOf(render?.[0] ?? "", "commandfor")}"`);
    const items = [...submenu.matchAll(/<a [^>]*data-slot="menu-link-item"[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map(([, href, label]) => ({
      href,
      label,
    }));

    expect(items).toEqual([
      { href: "/showcase/markdown", label: "Markdown" },
      { href: "/showcase/pdf", label: "PDF invoice" },
    ]);
    // Once in the menu popup and once in its collapsed disclosure twin.
    expect(text.split('href="/showcase/markdown"').length).toBe(3);
  });
});
