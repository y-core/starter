import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

/** auth-forge's checkout, which the suite serves beside starter: `AUTH_FORGE_DIR`, `../auth-forge` where unset. */
export const authForgeDir = resolve(root, process.env["AUTH_FORGE_DIR"] ?? "../auth-forge");

/** Whether `AUTH_FORGE_DIR` holds a Worker to serve. */
export function hasAuthForge(): boolean {
  return existsSync(join(authForgeDir, "wrangler.jsonc"));
}

/** Whether `AUTH_FORGE_DIR` held a Worker when this module loaded. */
export const authForgePresent = hasAuthForge();

/** The one line a run fails with when auth-forge is absent. */
export const absentReason = `auth-forge not found at ${authForgeDir}: set AUTH_FORGE_DIR to its checkout to run the integration suite`;
