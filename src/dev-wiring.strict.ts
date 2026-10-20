import type { DevWiring } from "./app/types";

/** The wiring every build but `forge cf dev` resolves `#app/dev-wiring` to, which adds nothing. */
export const devWiring: DevWiring = { csp: {} };
