/** The showcase slice as mounted on this app: its reachability, this app's headers on it, and its nav entry. */
import { describe, expect, it } from "bun:test";

import { createHref, listRoutePaths } from "@y-core/forge/router";
import { readAttribute, findElement, readInnerMarkup, findTag } from "@y-core/forge/testing";

import { showcaseRouteMap } from "../../../src/showcase/routes";
import { app } from "../app";
import { createMinimumEnv } from "../bindings";

const MINIMUM_ENV = createMinimumEnv();

describe("the showcase mount", () => {
  it("routes every GET path the slice declares, so one declared and never mounted fails here", async () => {
    for (const path of listRoutePaths(showcaseRouteMap, { method: "GET" }).map((pattern) => createHref(pattern))) {
      const { status } = await app.request(path, {}, MINIMUM_ENV);
      expect([path, status === 404]).toEqual([path, false]);
    }
  });

  it("routes every POST path the slice declares", async () => {
    for (const path of listRoutePaths(showcaseRouteMap, { method: "POST" }).map((pattern) => createHref(pattern))) {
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
  const nav = withoutDisclosures(findElement(html, "nav", 'aria-label="Primary"'));
  return [...nav.matchAll(/data-slot="(?:menu-trigger|navbar-link)"[^>]*>\s*(?:<span>)?([^<]*)/g)].map(([, label = ""]) => label);
}

/** The `<div>` whose open tag carries `selector`, through its matching close rather than the first nested one. */
function divOf(html: string, selector: string): string {
  const start = html.indexOf(findTag(html, selector));
  const tags = /<div[\s>]|<\/div>/g;
  tags.lastIndex = start;
  let depth = 0;
  for (let match = tags.exec(html); match !== null; match = tags.exec(html)) {
    depth += match[0] === "</div>" ? -1 : 1;
    if (depth === 0) return html.slice(start, tags.lastIndex);
  }
  return "";
}

type MenuEntry = { label: string; href: string } | { label: string; items: MenuEntry[] };

const MENU_ENTRY =
  /<button[^>]*data-slot="menu-submenu-trigger"[^>]*>[\s\S]*?<\/button>|<a [^>]*data-slot="menu-link-item"[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g;

/** The popup `id` names as an ordered tree, each submenu read from its own popup and skipped in its parent's. */
function menuTree(html: string, id: string): MenuEntry[] {
  const popup = divOf(html, `id="${id}"`);
  const entries: MenuEntry[] = [];
  const matcher = new RegExp(MENU_ENTRY.source, "g");
  matcher.lastIndex = popup.indexOf(">") + 1;
  for (let match = matcher.exec(popup); match !== null; match = matcher.exec(popup)) {
    const [entry, href, label] = match;
    if (href !== undefined) {
      entries.push({ label: label ?? "", href });
      continue;
    }
    const childId = readAttribute(entry, "commandfor");
    const child = divOf(popup, `id="${childId}"`);
    entries.push({ label: readInnerMarkup(findElement(entry, "span")), items: menuTree(popup, childId) });
    matcher.lastIndex = popup.indexOf(child) + child.length;
  }
  return entries;
}

describe("the showcase nav entry", () => {
  it("leads the bar with the Forge Showcase menu, and the production bar carries no Logs or Uploads entry", async () => {
    const labels = barLabels(await (await app.request("/", {}, MINIMUM_ENV)).text());

    expect(labels[0]).toBe("Forge Showcase");
    expect(labels.filter((label) => label === "Logs" || label === "Uploads")).toEqual([]);
  });

  it("nests UI, then Render with its PDF submenu, then Platform, inside the Forge Showcase menu, each entry resolving to its page", async () => {
    const text = await (await app.request("/", {}, MINIMUM_ENV)).text();

    expect(menuTree(text, readAttribute(text, "commandfor", 'data-slot="menu-trigger"'))).toEqual([
      {
        label: "UI",
        items: [
          { label: "Components", href: "/showcase/ui" },
          { label: "Interactive", href: "/showcase/ui/interactive" },
          { label: "Runtime", href: "/showcase/ui/runtime" },
          { label: "HTMX", href: "/showcase/ui/htmx" },
          { label: "Chrome", href: "/showcase/ui/chrome" },
          { label: "Turnstile", href: "/showcase/ui/turnstile" },
          { label: "Theme customiser", href: "/showcase/ui/theme" },
        ],
      },
      {
        label: "Render",
        items: [
          { label: "Markdown", href: "/showcase/markdown" },
          {
            label: "PDF",
            items: [
              { label: "Invoice", href: "/showcase/pdf" },
              { label: "Report", href: "/showcase/pdf/report" },
              { label: "Agreement", href: "/showcase/pdf/agreement" },
              { label: "Attachments", href: "/showcase/pdf/attachments" },
            ],
          },
        ],
      },
      {
        label: "Platform",
        items: [
          { label: "KV cache", href: "/showcase/platform/kv" },
          { label: "R2 objects", href: "/showcase/platform/r2" },
          { label: "D1 queries", href: "/showcase/platform/d1" },
          { label: "Signing and sealing", href: "/showcase/platform/signing" },
          { label: "Context &amp; logging", href: "/showcase/platform/context" },
        ],
      },
    ]);
  });

  it("repeats every showcase link once in the collapsed disclosure twin", async () => {
    const text = await (await app.request("/", {}, MINIMUM_ENV)).text();

    for (const href of ["/showcase/ui", "/showcase/ui/interactive", "/showcase/ui/theme", "/showcase/markdown", "/showcase/pdf"]) {
      expect([href, text.split(`href="${href}"`).length]).toEqual([href, 3]);
    }
  });
});
