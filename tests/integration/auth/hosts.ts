import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { experimental_readRawConfig } from "wrangler";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

// Not forge's `parseWranglerConfig`: a `tooling` subpath is build-time only, refused under `tests/` (`forge-tooling-subpath-build-time-only`).
const { rawConfig } = experimental_readRawConfig({ config: join(ROOT, "wrangler.jsonc") });

function testVar(name: string): string {
  const value: unknown = rawConfig.env?.["test"]?.vars?.[name];
  if (typeof value !== "string") throw new Error(`wrangler.jsonc: env.test.vars.${name} is not a string, and the integration suite reads it`);
  return value;
}

/** auth-forge's origin: the issuer starter's `env.test` names. */
export const AUTH_ORIGIN = testVar("AUTH_ISSUER");

/** starter's client id on auth-forge, as `env.test` presents it and the global setup registers it. */
export const CLIENT_ID = testVar("AUTH_CLIENT_ID");

/** starter's origin, on a host of its own. */
export const STARTER_ORIGIN = "https://starter.localhost:8791";

/** The client's slug on auth-forge. */
export const CLIENT_SLUG = "starter";

/** The name the global setup registers starter's client under, which auth-forge's pages show the visitor. */
export const CLIENT_NAME = "Starter";

/** The file recording the last TOTP step each account spent this run; reset per run. */
export const SPENT_STEPS = join(ROOT, ".wrangler", "integration-totp.json");
