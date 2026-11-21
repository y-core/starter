import type { Forge } from "@y-core/forge/app";
import { createController } from "@y-core/forge/router";

import type { AppEnv, AppNavContribution } from "../app/types";
import type { HomeContribution } from "../controllers/home";
import { routes } from "../routes";
import { renderContactSection } from "./controllers/section";
import { contactAction } from "./controllers/submit";
import { content } from "./model/contact.content";
import { contactRouteMap } from "./routes";

/** Mounts the contact slice on the app. */
export function registerContact(app: Forge<AppEnv>): void {
  app.map(contactRouteMap, createController(contactRouteMap, { actions: { submit: contactAction } }));
}

/** The contact slice's bar and footer links. */
export const contactNav: AppNavContribution<"contact"> = {
  items: [{ label: "Contact", href: "contact" }],
  // The bar is in the shared layout, so a bare `#contact` would point at nothing off the home page.
  hrefs: { contact: `${routes.home.href()}#contact` },
  footer: [{ label: "Contact", href: "contact" }],
};

/** The contact slice's hero calls to action and home section. */
export const contactHome: { home: readonly HomeContribution[] } = {
  home: [
    {
      ctas: [
        { label: content.ctaPrimaryLabel, href: "#contact", emphasis: "primary" },
        { label: content.ctaSecondaryLabel, href: "#contact", emphasis: "secondary" },
      ],
      section: renderContactSection,
    },
  ],
};
