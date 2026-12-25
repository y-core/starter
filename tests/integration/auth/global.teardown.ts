import { rmSync } from "node:fs";

import { spentSteps } from "./hosts";

export default function globalTeardown(): void {
  rmSync(spentSteps, { force: true });
}
