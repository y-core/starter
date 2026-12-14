import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** auth-forge's checkout, which the suite serves beside starter: `AUTH_FORGE_DIR`, `../auth-forge` where unset. */
export const AUTH_FORGE_DIR = resolve(ROOT, process.env["AUTH_FORGE_DIR"] ?? "../auth-forge");

/** Whether `AUTH_FORGE_DIR` holds a Worker to serve. */
export function hasAuthForge(): boolean {
  return existsSync(join(AUTH_FORGE_DIR, "wrangler.jsonc"));
}

/** Whether `AUTH_FORGE_DIR` held a Worker when this module loaded. */
export const AUTH_FORGE_PRESENT = hasAuthForge();

/** The one line a run fails with when auth-forge is absent. */
export const ABSENT_REASON = `auth-forge not found at ${AUTH_FORGE_DIR}: set AUTH_FORGE_DIR to its checkout to run the integration suite`;
