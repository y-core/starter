/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { AUTH_THEME_LINK_SCOPE } from "@y-core/forge/auth";
import type { NavSlotRender } from "@y-core/forge/ui/chrome";
import { Button, Menu } from "@y-core/forge/ui/core";

/** An Account-menu link to the auth host: a menu row inside the menu, a ghost button in the drawer. */
export function authLinkSlot(href: string, label: string, ref: string): NavSlotRender {
  return ({ inMenu }) =>
    inMenu ? (
      <Menu.LinkItem href={href} data-ref={ref} data-scope={AUTH_THEME_LINK_SCOPE}>
        {label}
      </Menu.LinkItem>
    ) : (
      <Button asChild={true} tone='neutral' appearance='ghost' size='sm' class='w-full justify-start'>
        <a href={href} data-ref={ref} data-scope={AUTH_THEME_LINK_SCOPE}>
          {label}
        </a>
      </Button>
    );
}
