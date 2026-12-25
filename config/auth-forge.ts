import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

/** Set by `AUTH_FORGE_DIR`, and `../auth-forge` where it is unset. */
export const authForgeDir = resolve(root, process.env["AUTH_FORGE_DIR"] ?? "../auth-forge");

export function hasAuthForge(): boolean {
  return existsSync(join(authForgeDir, "wrangler.jsonc"));
}

/** Read once, when this module loads. */
export const authForgePresent = hasAuthForge();

export const absentReason = `auth-forge not found at ${authForgeDir}: set AUTH_FORGE_DIR to its checkout to run the integration suite`;
