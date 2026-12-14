import { rmSync } from "node:fs";

import { SPENT_STEPS } from "./hosts";

/** Removes the run's spent TOTP steps. */
export default function globalTeardown(): void {
  rmSync(SPENT_STEPS, { force: true });
}
