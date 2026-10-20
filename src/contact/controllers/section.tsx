/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { readTurnstileKey } from "@y-core/forge/app";
import type { AppContext as ForgeAppContext } from "@y-core/forge/context";
import type { JSXNode } from "@y-core/forge/render/jsx";

import type { AppEnv } from "../../app/types";
import { mintContactCsrf } from "../app/middleware";
import { content } from "../model/contact.content";
import { contactRouteMap } from "../routes";
import { ContactSection } from "../views/section";

/** Renders the home page's contact section, carrying a token minted for the route its form posts to. */
export async function renderContactSection(c: ForgeAppContext<AppEnv>): Promise<JSXNode> {
  const csrfToken = await mintContactCsrf(c, contactRouteMap.submit.href());
  return <ContactSection content={content} csrfToken={csrfToken} turnstileSiteKey={await readTurnstileKey(c, "siteKey")} />;
}
