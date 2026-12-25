import { createContextVar } from "@y-core/forge/context";
import type { AppContext as ForgeAppContext } from "@y-core/forge/context";
import { getNonce } from "@y-core/forge/security";
import { resolveNavState } from "@y-core/forge/ui/chrome";

import type { AppConfig, AppEnv, AppPrimaryNav, RenderContext } from "./types";

export async function renderContext(c: ForgeAppContext<AppEnv>, config: AppConfig, primaryNav: AppPrimaryNav): Promise<RenderContext> {
  return { nav: await resolveNavState(primaryNav, c), baseUrl: config.site.url.origin, nonce: getNonce(c) };
}

// A 404 never echoes the request path, so markup built from the URL, such as a return-to, reads this first.
export const notFoundCtx = createContextVar<true>("app.not-found");
