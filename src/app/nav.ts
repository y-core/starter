import type { AppContext as ForgeAppContext } from "@y-core/forge/context";
import type { NavDefinition, NavLink, NavSectionItem } from "@y-core/forge/ui/chrome";

import { routes } from "../routes";
import type { AppEnv, NavState } from "./types";

/** Resolves what one contributor's entries show this request's viewer. @public */
export type NavStateResolver = (c: ForgeAppContext<AppEnv>) => Promise<NavState>;

/** A contributor's bar entries and the route-map keys they name, resolved to the URLs they render as. @public */
export interface NavContribution {
  items: readonly NavSectionItem[];
  hrefs: Readonly<Record<string, string>>;
  footer?: readonly Pick<NavLink, "label" | "href">[] | undefined;
  state?: NavStateResolver | undefined;
}

/** One app's primary navbar, composed from every contribution made at registration. @public */
export interface PrimaryNav {
  contribute: (contribution: NavContribution) => void;
  definition: () => NavDefinition;
  footer: () => readonly Pick<NavLink, "label" | "href">[];
  resolveHref: (key: string) => string;
  states: () => readonly NavStateResolver[];
}

// Never label a nav entry "Menu", at any depth: forge hard-codes `aria-label='Menu'` on the mobile
// toggle whose panel these entries render inside, and two nested controls must not share one name.
function refuseMenuLabel(items: readonly NavSectionItem[]): void {
  for (const item of items) {
    if ("label" in item && item.label?.trim().toLowerCase() === "menu") {
      throw new Error(`nav: a nav entry may not be labelled "${item.label}".`);
    }
    if ("items" in item) refuseMenuLabel(item.items);
    if ("group" in item) refuseMenuLabel(item.group);
    if ("groups" in item) refuseMenuLabel(item.groups);
  }
}

/** Creates one app's primary navbar; contributed entries render in arrival order. @public */
export function createPrimaryNav(): PrimaryNav {
  const bar: NavSectionItem[] = [];
  const footer: Pick<NavLink, "label" | "href">[] = [];
  const states: NavStateResolver[] = [];
  const hrefs = new Map<string, string>();
  const resolveHref = (key: string): string => hrefs.get(key) ?? routes.home.href();
  return {
    contribute: ({ items, hrefs: added, footer: links = [], state }) => {
      refuseMenuLabel(items);
      const taken = Object.keys(added).find((key) => hrefs.has(key));
      if (taken !== undefined) throw new Error(`nav: the route-map key "${taken}" is already contributed.`);
      for (const [key, href] of Object.entries(added)) hrefs.set(key, href);
      bar.push(...items);
      footer.push(...links);
      if (state !== undefined) states.push(state);
    },
    definition: () => ({ sections: [{ items: [...bar] }] }),
    footer: () => footer.map((link) => ({ label: link.label, href: resolveHref(link.href) })),
    resolveHref,
    states: () => [...states],
  };
}
