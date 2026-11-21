import { isDevBuildArmed, whenArmed } from "@y-core/forge/relax";

import { createRevealingConsoleNotifier } from "../auth/services/auth.notify.dev"; /* feature:auth */
import { logsNav, mountLogViewer } from "../controllers/logs.dev";
import { devWiring as strictDevWiring } from "./relax.strict";
import type { DevWiring } from "./types";

// Deterministic per Wrangler version, so it drifts only on a major upgrade: regenerate it from the
// browser console's CSP violation report, which suggests the `sha256-…` to paste here.
const WRANGLER_LIVE_RELOAD_HASH = "'sha256-g5a3SrOYIecCloZ8S7M4xdT1pbYi6e7mjHrmwphRxfE='";

/** The wiring an armed build answers with: the live-reload hash, the log viewer and the revealing notifier. */
export function createDevWiring(): DevWiring {
  const wiring: DevWiring = { csp: { scriptSrc: [WRANGLER_LIVE_RELOAD_HASH] }, mount: mountLogViewer, nav: logsNav };
  wiring.notifier = createRevealingConsoleNotifier; /* feature:auth */
  return wiring;
}

/** The wiring `forge cf dev` resolves `#app/relax` to, relaxed only in a build `isDevBuildArmed` accepts. */
export const devWiring: typeof strictDevWiring = whenArmed(isDevBuildArmed, createDevWiring, strictDevWiring);
