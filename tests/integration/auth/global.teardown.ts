import { rmSync } from "node:fs";

import { spentSteps } from "./hosts";

// warden-allow code-rules-named-exports — Playwright reads a global teardown by its default export
export default function globalTeardown(): void {
  rmSync(spentSteps, { force: true });
}
