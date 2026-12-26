import { describe, expect, it } from "bun:test";

import { assets } from "@assets";
import { readAttribute, readAttributes, readClasses, findElement, findTag, findTags } from "@y-core/forge/testing";

import { app } from "./app";
import { createMinimumEnv } from "./bindings";

const BRAND = 'aria-label="Forge Studio — Home"';

const minimumEnv = createMinimumEnv();

const NOINDEX = '<meta name="robots" content="noindex">';

async function getHomeHtml(): Promise<string> {
  const res = await app.request("/", {}, minimumEnv);
  return res.text();
}

describe("Layout — page meta", () => {
  it("leaves the site's own title uncomposed and keeps the canonical on the one indexable page", async () => {
    const text = await getHomeHtml();
    expect(findElement(text, "title")).toBe("<title>Forge Studio</title>");
    expect(findElement(text, "link", 'rel="canonical"')).toBe('<link rel="canonical" href="https://example.com/">');
    expect(findElement(text, "meta", 'name="robots"')).toBe("");
  });

  it("composes a page's own title with the site's, and drops the canonical it is noindex against", async () => {
    const res = await app.request("/does-not-exist", {}, minimumEnv);
    const text = await res.text();
    expect(res.status).toBe(404);
    expect(findElement(text, "title")).toBe("<title>Page not found — Forge Studio</title>");
    expect(findElement(text, "meta", 'name="robots"')).toBe(NOINDEX);
    expect(findElement(text, "link", 'rel="canonical"')).toBe("");
  });

  it("carries the site's shared description and OG tags onto a page that states neither", async () => {
    const res = await app.request("/does-not-exist", {}, minimumEnv);
    const text = await res.text();
    expect(findElement(text, "meta", 'property="og:title"')).toBe('<meta property="og:title" content="Forge Studio">');
    expect(findElement(text, "meta", 'property="og:type"')).toBe('<meta property="og:type" content="website">');
    expect(findElement(text, "meta", 'name="twitter:card"')).toBe('<meta name="twitter:card" content="summary">');
  });

  it("renders the JSON-LD once, nonced, so the strict policy admits it", async () => {
    const text = await getHomeHtml();
    const scripts = text.match(/<script type="application\/ld\+json" nonce="[^"]+">/g) ?? [];
    expect(scripts.length).toBe(1);
  });
});

describe("Layout — dead mobile-nav-markup regression guards", () => {
  it("contains no data-ref nav-toggle/nav-menu/nav-link markup in double-quoted form", async () => {
    const text = await getHomeHtml();
    expect(findTags(text, 'data-ref="nav-toggle"')).toEqual([]);
    expect(findTags(text, 'data-ref="nav-menu"')).toEqual([]);
    expect(findTags(text, 'data-ref="nav-link"')).toEqual([]);
  });

  it("contains no data-ref nav-toggle/nav-menu/nav-link markup in single-quoted form", async () => {
    const text = await getHomeHtml();
    for (const ref of ["nav-toggle", "nav-menu", "nav-link"]) {
      // warden-allow apps-code-review-substring-markup — single-quoted markup, which the markup helpers do not read
      expect(text).not.toContain(`data-ref='${ref}'`);
    }
  });

  it('renders data-slot="navbar" on the <details> the CSS and viewport-collapse controller key off', async () => {
    const text = await getHomeHtml();
    expect(findTag(text, 'data-slot="navbar"').startsWith("<details ")).toBe(true);
    expect(readAttributes(text, 'data-slot="navbar"')).toEqual({
      "data-slot": "navbar",
      id: "primary-nav",
      "data-navbar-drawer": "",
      "data-side": "top",
    });
  });

  it('renders data-scope="navbar" so the eager Resumable scope resumes the bar', async () => {
    const text = await getHomeHtml();
    expect(findTag(text, 'data-scope="navbar"').startsWith("<div ")).toBe(true);
    expect(Object.keys(readAttributes(text, 'data-scope="navbar"'))).toEqual(["data-scope", "data-island-state"]);
  });
});

describe("Layout — nav landmark structure", () => {
  it("renders exactly one Primary <nav>", async () => {
    const text = await getHomeHtml();
    const primaryCount = (text.match(/<nav aria-label="Primary"/g) ?? []).length;
    expect(primaryCount).toBe(1);
  });

  it('does not render a duplicate aria-label="Mobile" landmark', async () => {
    const text = await getHomeHtml();
    expect(findTags(text, 'aria-label="Mobile"')).toEqual([]);
  });

  it('renders id="primary-nav" on the navbar', async () => {
    const text = await getHomeHtml();
    expect(readAttribute(text, "id", 'data-slot="navbar"')).toBe("primary-nav");
  });
});

describe("Layout — sticky neutralization on the navbar <details>", () => {
  // Tokens rather than the whole class attribute, which would fail on a library restyle that changed
  // nothing about this override.
  function navbarTokens(html: string): Set<string> {
    return new Set(readClasses(html, 'data-slot="navbar"'));
  }

  it("keeps this app's positioning overrides through the merge", async () => {
    const tokens = navbarTokens(await getHomeHtml());

    expect(["static", "z-auto", "bg-transparent"].filter((token) => !tokens.has(token))).toEqual([]);
  });

  it("drops the library defaults those overrides conflict with, which is the whole reason they are set", async () => {
    const tokens = navbarTokens(await getHomeHtml());

    expect(["sticky", "z-40", "bg-background/95"].filter((token) => tokens.has(token))).toEqual([]);
  });

  it("reads a class attribute at all, so the two cases above are not both passing on an empty match", async () => {
    expect(navbarTokens(await getHomeHtml()).size).toBeGreaterThan(0);
  });
});

function barEntries(html: string): { slot: string; label: string }[] {
  const nav = findElement(html, "nav", 'aria-label="Primary"');
  return [...nav.matchAll(/data-slot="(menu-trigger|navbar-link)"[^>]*>\s*(?:<span>)?([^<]*)/g)].map(([, slot = "", label = ""]) => ({
    slot,
    label,
  }));
}

describe("Layout — nav content", () => {
  it('labels the mobile toggle with the hard-coded aria-label="Menu"', async () => {
    expect(readAttribute(await getHomeHtml(), "aria-label", 'data-slot="navbar-toggle"')).toBe("Menu");
  });

  it("links no log viewer from the production bar, which serves none", async () => {
    const text = await getHomeHtml();
    expect(findElement(text, "a", 'href="/logs"')).toBe("");
    expect(barEntries(text).filter((entry) => entry.label === "Logs")).toEqual([]);
  });

  it("renders the theme toggle after the navbar", async () => {
    const text = await getHomeHtml();
    const nav = text.indexOf('<nav aria-label="Primary"');
    const theme = text.indexOf(findTag(text, 'data-scope="theme"'));
    expect(nav).toBeGreaterThan(-1);
    expect(theme).toBeGreaterThan(text.indexOf("</nav>", nav));
  });
});

describe("Layout — brand link identity vs navigation", () => {
  it("renders the brand link to / outside the <nav> element", async () => {
    const text = await getHomeHtml();
    const brandIdx = text.indexOf(findTag(text, 'aria-label="Forge Studio — Home"'));
    const navIdx = text.indexOf('<nav aria-label="Primary"');
    expect(brandIdx).toBeGreaterThan(-1);
    expect(navIdx).toBeGreaterThan(-1);
    expect(brandIdx).toBeLessThan(navIdx);
  });
});

describe("Layout — the brand link on every page the shell renders", () => {
  it("points the home page's brand link at /", async () => {
    expect(readAttribute(await getHomeHtml(), "href", BRAND)).toBe("/");
  });

  it("points the offline page's brand link at /", async () => {
    const res = await app.request("/offline", {}, minimumEnv);
    expect(res.status).toBe(200);
    expect(readAttribute(await res.text(), "href", BRAND)).toBe("/");
  });

  it("points the not-found page's brand link at /", async () => {
    const res = await app.request("/unknown-page", {}, minimumEnv);
    expect(res.status).toBe(404);
    expect(readAttribute(await res.text(), "href", BRAND)).toBe("/");
  });
  // feature:showcase:begin

  it("points a slice page's brand link at /", async () => {
    const res = await app.request("/showcase/ui", {}, minimumEnv);
    expect(res.status).toBe(200);
    expect(readAttribute(await res.text(), "href", BRAND)).toBe("/");
  });
  // feature:showcase:end
});

describe("Layout — ThemeToggle single instance", () => {
  it('renders data-scope="theme" exactly once', async () => {
    const text = await getHomeHtml();
    const count = (text.match(/data-scope="theme"/g) ?? []).length;
    expect(count).toBe(1);
  });
});

describe("Layout — skip link", () => {
  it("renders the #main-content skip link before <header", async () => {
    const text = await getHomeHtml();
    const skipIdx = text.indexOf(findTag(text, 'href="#main-content"'));
    const headerIdx = text.indexOf("<header");
    expect(skipIdx).toBeGreaterThan(-1);
    expect(headerIdx).toBeGreaterThan(-1);
    expect(skipIdx).toBeLessThan(headerIdx);
  });

  it("targets the one <main>, which the shell wraps around the page's own markup", async () => {
    const text = await getHomeHtml();
    expect(text.match(/<main[\s>][^>]*>/g)).toEqual(['<main id="main-content" class="flex min-h-0 flex-1 flex-col">']);
    expect(text.indexOf('<main id="main-content"')).toBeLessThan(text.indexOf('<section id="home"'));
  });
});

describe("Layout — hamburger/close sprite pair", () => {
  it("renders both the hamburger and close icon refs in the toggle summary, and neither panel glyph", async () => {
    const sprite = assets.path("svg/sprite.svg");
    const toggle = findElement(await getHomeHtml(), "summary", 'data-slot="navbar-toggle"');
    const refs = [...toggle.matchAll(/<use href="([^"]*)"><\/use>/g)].map((match) => match[1]);
    expect(refs).toEqual([`${sprite}#icon-hamburger`, `${sprite}#icon-close`]);
  });
});
