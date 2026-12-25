import type { DevWiring } from "./types";

/** What every build but `forge cf dev` resolves `#app/relax` to. */
export const devWiring = (): DevWiring => ({ csp: {} });
