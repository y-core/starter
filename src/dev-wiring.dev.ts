import type { DevWiring } from "./app/types";
import { createRevealingConsoleNotifier } from "./auth/services/auth.notify.dev"; /* feature:auth */
import { mountLogViewer } from "./controllers/logs.dev";
import { devWiring as strictDevWiring } from "./dev-wiring.strict";

declare const __FORGE_DEV__: boolean | undefined;

// Deterministic per Wrangler version, so it drifts only on a major upgrade: regenerate it from the
// browser console's CSP violation report, which suggests the `sha256-…` to paste here.
const WRANGLER_LIVE_RELOAD_HASH = "'sha256-g5a3SrOYIecCloZ8S7M4xdT1pbYi6e7mjHrmwphRxfE='";

function createDevWiring(): DevWiring {
  const wiring: DevWiring = { csp: { scriptSrc: [WRANGLER_LIVE_RELOAD_HASH] }, mount: mountLogViewer };
  wiring.notifier = createRevealingConsoleNotifier(); /* feature:auth */
  return wiring;
}

/** The wiring `forge cf dev` resolves `#app/dev-wiring` to, relaxed only in a build that defines `__FORGE_DEV__`. */
export const devWiring: DevWiring = typeof __FORGE_DEV__ !== "undefined" && __FORGE_DEV__ === true ? createDevWiring() : strictDevWiring;
