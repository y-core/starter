import { rmSync } from "node:fs";

import { spentSteps } from "./hosts";

/** Removes the run's spent TOTP steps. */
export default function globalTeardown(): void {
  rmSync(spentSteps, { force: true });
}
