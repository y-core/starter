import { isDevBuildArmed, whenArmed } from "@y-core/forge/relax";
import { registerDevMailbox } from "@y-core/forge/services/mail/dev"; /* feature:email */

import { logsNav, mountLogViewer } from "../controllers/logs.dev";
import { devMailbox, devMailer } from "../email/services/mail.dev"; /* feature:email */
import { configStore } from "./config"; /* feature:email */
// warden-allow code-rules-import-alias — separates the strict wiring from the development one of the same name
import { devWiring as strictDevWiring } from "./relax.strict";
import type { DevWiring } from "./types";

// Deterministic per Wrangler version, so it drifts only on a major upgrade: regenerate it from the
// browser console's CSP violation report, which suggests the `sha256-…` to paste here.
const WRANGLER_LIVE_RELOAD_HASH = "'sha256-g5a3SrOYIecCloZ8S7M4xdT1pbYi6e7mjHrmwphRxfE='";

export function createDevWiring(): DevWiring {
  return {
    csp: { scriptSrc: [WRANGLER_LIVE_RELOAD_HASH] },
    mail: devMailer, // feature:email
    mount: (app) => {
      mountLogViewer(app);
      registerDevMailbox(app, devMailbox, { token: (c) => configStore.get(c.env).devMailbox.token }); // feature:email
    },
    nav: logsNav,
  };
}

/** Relaxed only in a build `isDevBuildArmed` accepts. */
export const devWiring: typeof strictDevWiring = whenArmed(isDevBuildArmed, createDevWiring, strictDevWiring);
