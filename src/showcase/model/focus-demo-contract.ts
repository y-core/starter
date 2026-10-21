/** The `data-ref` of the composite the roving-focus scope mounts on. @internal */
export const ROVING_GROUP_REF = "roving-demo";

/** The accessible name of the roving-focus composite. @internal */
export const ROVING_GROUP_LABEL = "Mail folders";

/** The attribute that admits an element to the roving-focus ring. @internal */
export const ROVING_ITEM_ATTR = "data-roving-item";

/** The selector the roving-focus controller lists its items by. @internal */
export const ROVING_ITEM_SELECTOR = `[${ROVING_ITEM_ATTR}]`;

/** One item of the roving-focus demo, and which ring state it demonstrates. @internal */
export interface RovingItem {
  readonly label: string;
  readonly kind?: "initial" | "disabled" | "aria-disabled" | undefined;
}

/** The roving-focus demo's items, one of each ring state among them. @internal */
export const ROVING_ITEMS: readonly RovingItem[] = [
  { label: "Inbox" },
  { label: "Drafts", kind: "initial" },
  { label: "Sent", kind: "disabled" },
  { label: "Archive", kind: "aria-disabled" },
  { label: "Spam" },
  { label: "Trash" },
];

/** The `data-ref` of the disclosure the nav-drawer scope mounts on. @internal */
export const NAV_DRAWER_REF = "nav-drawer-demo";

/** The media query under which the demo disclosure acts as a drawer — every viewport. @internal */
export const NAV_DRAWER_QUERY = "all";

/** The selector, relative to the disclosure, of the panel the drawer traps focus in. @internal */
export const NAV_DRAWER_PANEL = ":scope > [data-slot~='collapsible-content']";

/** The scope action that shuts the demo drawer. @internal */
export const NAV_DRAWER_CLOSE = "closeDrawer";

/** The demo drawer's trigger text. @internal */
export const NAV_DRAWER_TRIGGER = "Open the drawer";

/** The accessible name of the demo drawer's panel. @internal */
export const NAV_DRAWER_LABEL = "Runtime demos";

/** The in-page links the demo drawer holds. @internal */
export const NAV_DRAWER_LINKS: readonly { readonly label: string; readonly href: string }[] = [
  { label: "Roving focus", href: "#roving-focus" },
  { label: "Lazy", href: "#lazy" },
];
