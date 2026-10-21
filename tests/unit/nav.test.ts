import { describe, expect, it } from "bun:test";

import type { NavSectionItem } from "@y-core/forge/ui/chrome";

import { createPrimaryNav, type NavStateResolver, type PrimaryNav } from "../../src/app/nav";
import type { NavState } from "../../src/app/types";

function labelOf(item: NavSectionItem): string {
  if ("heading" in item) return item.heading;
  return item.label ?? "";
}

function labels(nav: PrimaryNav): string[] {
  return nav.definition().sections.flatMap((section) => section.items.map(labelOf));
}

function fixedState(state: NavState): NavStateResolver {
  return () => Promise.resolve(state);
}

const ALPHA = { items: [{ label: "Alpha", href: "alpha" }], hrefs: { alpha: "/alpha" } };
const BETA = { items: [{ label: "Beta", href: "beta" }], hrefs: { beta: "/beta" } };

describe("createPrimaryNav — an uncontributed bar", () => {
  it("renders no entry when nothing is contributed", () => {
    expect(labels(createPrimaryNav())).toEqual([]);
  });

  it("returns one section", () => {
    expect(createPrimaryNav().definition().sections.length).toBe(1);
  });
});

describe("createPrimaryNav — resolveHref", () => {
  it("falls back to the home route on an unknown key", () => {
    expect(createPrimaryNav().resolveHref("unknown-key")).toBe("/");
  });

  it("still falls back to the home route on an unknown key after an unrelated contribution", () => {
    const nav = createPrimaryNav();
    nav.contribute(ALPHA);
    expect(nav.resolveHref("unknown-key")).toBe("/");
  });

  it("resolves a contributed key to the href its contributor supplied", () => {
    const nav = createPrimaryNav();
    nav.contribute(ALPHA);
    expect(nav.resolveHref("alpha")).toBe("/alpha");
  });
});

describe("createPrimaryNav — contribute", () => {
  it("renders contributions in arrival order", () => {
    const nav = createPrimaryNav();
    nav.contribute(ALPHA);
    nav.contribute(BETA);
    expect(labels(nav)).toEqual(["Alpha", "Beta"]);
  });

  it("follows arrival rather than any order of the labels themselves", () => {
    const nav = createPrimaryNav();
    nav.contribute(BETA);
    nav.contribute(ALPHA);
    expect(labels(nav)).toEqual(["Beta", "Alpha"]);
  });

  it("composes a nested menu, a link and a menu in arrival order", () => {
    const nav = createPrimaryNav();
    nav.contribute({
      items: [{ label: "Forge Showcase", items: [{ label: "UI", items: [{ label: "Components", href: "components" }] }] }],
      hrefs: { components: "/components" },
    });
    nav.contribute({ items: [{ label: "Contact", href: "contact" }], hrefs: { contact: "/#contact" } });
    nav.contribute({ items: [{ label: "Account", items: [{ label: "Sign in", href: "signin" }] }], hrefs: { signin: "/signin" } });
    expect(labels(nav)).toEqual(["Forge Showcase", "Contact", "Account"]);
  });

  it("refuses an item labelled Menu, which would share the mobile toggle's accessible name", () => {
    const nav = createPrimaryNav();
    expect(() => nav.contribute({ items: [{ label: "Menu", href: "menu" }], hrefs: { menu: "/menu" } })).toThrow(
      'nav: a nav entry may not be labelled "Menu".',
    );
    expect(labels(nav)).toEqual([]);
  });

  it("refuses Menu whatever its case and surrounding whitespace", () => {
    const nav = createPrimaryNav();
    expect(() => nav.contribute({ items: [{ label: " menu ", href: "menu" }], hrefs: { menu: "/menu" } })).toThrow(
      'nav: a nav entry may not be labelled " menu ".',
    );
    expect(labels(nav)).toEqual([]);
  });

  it("refuses Menu on a nested entry, which renders inside the same toggle's panel", () => {
    const nav = createPrimaryNav();
    const nested = { label: "Outer", items: [{ label: "Inner", items: [{ label: "Menu", href: "menu" }] }] };
    expect(() => nav.contribute({ items: [nested], hrefs: { menu: "/menu" } })).toThrow('nav: a nav entry may not be labelled "Menu".');
    expect(labels(nav)).toEqual([]);
    expect(nav.resolveHref("menu")).toBe("/");
  });

  it("refuses Menu on a link inside a section-level group", () => {
    const nav = createPrimaryNav();
    const grouped = { heading: "Links", group: [{ label: "Menu", href: "menu" }] };
    expect(() => nav.contribute({ items: [grouped], hrefs: { menu: "/menu" } })).toThrow('nav: a nav entry may not be labelled "Menu".');
    expect(labels(nav)).toEqual([]);
    expect(nav.resolveHref("menu")).toBe("/");
  });

  it("refuses Menu on a link inside a megamenu column", () => {
    const nav = createPrimaryNav();
    const mega = { label: "Explore", groups: [{ heading: "Column", group: [{ label: "Menu", href: "menu" }] }] };
    expect(() => nav.contribute({ items: [mega], hrefs: { menu: "/menu" } })).toThrow('nav: a nav entry may not be labelled "Menu".');
    expect(labels(nav)).toEqual([]);
    expect(nav.resolveHref("menu")).toBe("/");
  });

  it("accepts a group headed Menu, since the rule governs labels and a heading is not a control", () => {
    const nav = createPrimaryNav();
    nav.contribute({ items: [{ heading: "Menu", group: [{ label: "Alpha", href: "alpha" }] }], hrefs: { alpha: "/alpha" } });
    expect(labels(nav)).toEqual(["Menu"]);
  });

  it("refuses an href key an earlier contribution already owns, and keeps the first", () => {
    const nav = createPrimaryNav();
    nav.contribute(ALPHA);
    expect(() => nav.contribute({ items: [{ label: "Alpha again", href: "alpha" }], hrefs: { alpha: "/other" } })).toThrow(
      'nav: the route-map key "alpha" is already contributed.',
    );
    expect(nav.resolveHref("alpha")).toBe("/alpha");
    expect(labels(nav)).toEqual(["Alpha"]);
  });

  it("keeps each instance's contributions to itself", () => {
    const contributed = createPrimaryNav();
    const untouched = createPrimaryNav();
    contributed.contribute(ALPHA);

    expect(labels(untouched)).toEqual([]);
    expect(untouched.resolveHref("alpha")).toBe("/");
  });
});

describe("createPrimaryNav — states", () => {
  it("holds no resolver when nothing is contributed", () => {
    expect(createPrimaryNav().states()).toEqual([]);
  });

  it("holds no resolver for a contribution that states none", () => {
    const nav = createPrimaryNav();
    nav.contribute(ALPHA);
    expect(nav.states()).toEqual([]);
  });

  it("holds each contributed resolver in arrival order", () => {
    const nav = createPrimaryNav();
    const first = fixedState({ activeFilters: ["first"], slots: {} });
    const second = fixedState({ activeFilters: ["second"], slots: {} });
    nav.contribute({ ...ALPHA, state: first });
    nav.contribute({ ...BETA, state: second });
    expect(nav.states()).toEqual([first, second]);
  });

  it("refuses a contribution's resolver along with the contribution", () => {
    const nav = createPrimaryNav();
    const refused = { items: [{ label: "Menu", href: "menu" }], hrefs: { menu: "/menu" }, state: fixedState({ activeFilters: [], slots: {} }) };
    expect(() => nav.contribute(refused)).toThrow('nav: a nav entry may not be labelled "Menu".');
    expect(nav.states()).toEqual([]);
  });
});

describe("createPrimaryNav — footer", () => {
  it("is empty when nothing is contributed", () => {
    expect(createPrimaryNav().footer()).toEqual([]);
  });

  it("resolves each contributed footer link's key to its href, in contribution order", () => {
    const nav = createPrimaryNav();
    nav.contribute({ ...ALPHA, footer: [{ label: "Alpha", href: "alpha" }] });
    nav.contribute({ ...BETA, footer: [{ label: "Beta", href: "beta" }] });
    expect(nav.footer()).toEqual([
      { label: "Alpha", href: "/alpha" },
      { label: "Beta", href: "/beta" },
    ]);
  });
});
