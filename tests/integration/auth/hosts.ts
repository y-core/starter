import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { experimental_readRawConfig } from "wrangler";

const root = fileURLToPath(new URL("../../../", import.meta.url));

// Not forge's `parseWranglerConfig`: a `tooling` subpath is build-time only, refused under `tests/` (`forge-tooling-subpath-build-time-only`).
const { rawConfig } = experimental_readRawConfig({ config: join(root, "wrangler.jsonc") });

function testVar(name: string): string {
  const value: unknown = rawConfig.env?.["test"]?.vars?.[name];
  if (typeof value !== "string") throw new Error(`wrangler.jsonc: env.test.vars.${name} is not a string, and the integration suite reads it`);
  return value;
}

export const authOrigin = testVar("AUTH_ISSUER");

/** `env.test` presents it, and the global setup registers it. */
export const clientId = testVar("AUTH_CLIENT_ID");

export const STARTER_ORIGIN = "https://starter.localhost:8791";

export const CLIENT_SLUG = "starter";

export const CLIENT_NAME = "Starter";

/** Reset per run. */
export const spentSteps = join(root, ".wrangler", "integration-totp.json");
