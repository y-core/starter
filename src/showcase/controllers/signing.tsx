/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";

import { definePage } from "../../app/handlers";
import { resolveObjectLinkRing, resolveShowcaseWebhooks } from "../app/middleware";
import { showcaseRouteMap } from "../routes";
import { runSigningDemo } from "../services/signing";
import { SigningDemoView } from "../views/signing-demo";

const WEBHOOK_RECEIVER_PATH = "/showcase/platform/signing/webhook";

/** The signing page, running every sealing, signing, pseudonym and webhook primitive for this request and rendering the results. */
export function createSigningController() {
  return definePage(showcaseRouteMap.signing, {
    cache: "no-store",
    loader: async (c, config) =>
      runSigningDemo(
        { ring: await resolveObjectLinkRing(c), webhook: await resolveShowcaseWebhooks(c) },
        { messageId: crypto.randomUUID(), receiverUrl: new URL(WEBHOOK_RECEIVER_PATH, config.site.url.origin).toString(), now: Date.now },
      ),
    view: (c, _config, state) =>
      renderShell(c, <SigningDemoView data={state.data} />, {
        mount: "showcase",
        page: "signing",
        meta: { title: "Signing and sealing", robots: "noindex" },
      }),
  });
}
