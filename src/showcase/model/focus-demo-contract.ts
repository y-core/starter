export const ROVING_GROUP_REF = "roving-demo";

export const ROVING_GROUP_LABEL = "Mail folders";

export const ROVING_ITEM_ATTR = "data-roving-item";

export const rovingItemSelector = `[${ROVING_ITEM_ATTR}]`;

export interface RovingItem {
  readonly label: string;
  readonly kind?: "initial" | "disabled" | "aria-disabled" | undefined;
}

export const ROVING_ITEMS: readonly RovingItem[] = [
  { label: "Inbox" },
  { label: "Drafts", kind: "initial" },
  { label: "Sent", kind: "disabled" },
  { label: "Archive", kind: "aria-disabled" },
  { label: "Spam" },
  { label: "Trash" },
];

export const NAV_DRAWER_REF = "nav-drawer-demo";

export const NAV_DRAWER_QUERY = "all";

/** Relative to the disclosure. */
export const NAV_DRAWER_PANEL = ":scope > [data-slot~='collapsible-content']";

export const NAV_DRAWER_CLOSE = "closeDrawer";

export const NAV_DRAWER_TRIGGER = "Open the drawer";

export const NAV_DRAWER_LABEL = "Runtime demos";

export const NAV_DRAWER_LINKS: readonly { readonly label: string; readonly href: string }[] = [
  { label: "Roving focus", href: "#roving-focus" },
  { label: "Lazy", href: "#lazy" },
];
