import { describe, expect, it } from "bun:test";

import { CoreIcon } from "@assets";
import { createPrimaryNav, Navbar } from "@y-core/forge/ui/chrome";
import type { NavSectionItem } from "@y-core/forge/ui/chrome";

import type { AppNavContribution, AppPrimaryNav } from "../../src/app/types";

function labels(nav: AppPrimaryNav): string[] {
  return nav
    .definition()
    .sections.flatMap((section) => section.items.map((item: NavSectionItem) => ("heading" in item ? item.heading : (item.label ?? ""))));
}

function appNav(contributions: readonly AppNavContribution<string>[]): AppPrimaryNav {
  return createPrimaryNav(contributions);
}

const ALPHA: AppNavContribution<string> = { items: [{ label: "Alpha", href: "alpha" }], hrefs: { alpha: "/alpha" } };
const BETA: AppNavContribution<string> = { items: [{ label: "Beta", href: "beta" }], hrefs: { beta: "/beta" } };

describe("AppPrimaryNav — resolveHref", () => {
  it("resolves a contributed key to the href its contributor supplied", () => {
    const nav = appNav([ALPHA]);
    expect(nav.resolveHref("alpha")).toBe("/alpha");
  });

  it("throws on a key no contribution supplies, rather than linking home", () => {
    const nav = appNav([ALPHA]);
    expect(() => nav.resolveHref("unknown-key")).toThrow('createPrimaryNav: no href is contributed for the key "unknown-key".');
  });

  it("keeps each instance's contributions to itself", () => {
    const contributed = appNav([ALPHA]);
    const untouched = appNav([]);
    expect(contributed.resolveHref("alpha")).toBe("/alpha");
    expect(() => untouched.resolveHref("alpha")).toThrow('createPrimaryNav: no href is contributed for the key "alpha".');
  });
});

describe("AppPrimaryNav — the contribution list", () => {
  it("renders contributions in list order", () => {
    expect(labels(appNav([BETA, ALPHA]))).toEqual(["Beta", "Alpha"]);
  });

  it("accepts a second contribution whose keys are its own", () => {
    expect(appNav([ALPHA, BETA]).resolveHref("beta")).toBe("/beta");
  });

  it("refuses a key an earlier contribution already owns", () => {
    const again: AppNavContribution<string> = { items: [{ label: "Alpha again", href: "alpha" }], hrefs: { alpha: "/other" } };
    expect(() => appNav([ALPHA, again])).toThrow('createPrimaryNav: the key "alpha" is already contributed.');
  });

  it("accepts an entry whose label differs from the navbar toggle's", () => {
    expect(labels(appNav([{ items: [{ label: "Menus", href: "menus" }], hrefs: { menus: "/menus" } }]))).toEqual(["Menus"]);
  });

  it("leaves an entry labeled as the navbar toggle, with its resolver, for the navbar to refuse when rendered", () => {
    const refused: AppNavContribution<string> = {
      items: [{ label: " menu ", href: "menu" }],
      hrefs: { menu: "/menu" },
      state: () => Promise.resolve({ activeFilters: [], slots: {} }),
    };
    const nav = appNav([refused]);
    expect(() => Navbar({ config: nav.definition(), resolveHref: nav.resolveHref, icon: CoreIcon })).toThrow(
      `Navbar: a nav entry may not be labeled " menu "; the bar's toggle owns that name.`,
    );
  });
});

describe("AppPrimaryNav — footer", () => {
  it("resolves each contributed footer link's key to its href, in list order", () => {
    const nav = appNav([
      { ...ALPHA, footer: [{ label: "Alpha", href: "alpha" }] },
      { ...BETA, footer: [{ label: "Beta", href: "beta" }] },
    ]);
    expect(nav.footer()).toEqual([
      { label: "Alpha", href: "/alpha" },
      { label: "Beta", href: "/beta" },
    ]);
  });

  it("refuses a footer link whose key no contribution supplies", () => {
    expect(() => appNav([{ items: [], hrefs: {}, footer: [{ label: "Lost", href: "lost" }] }])).toThrow(
      'createPrimaryNav: the link "Lost" names the key "lost", which no contribution gives an href.',
    );
  });
});
