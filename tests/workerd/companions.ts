import type { ServeWorkerOptions } from "@y-core/forge/testing/harness";

const COMPANIONS: { config: string }[] = [];
COMPANIONS.push({ config: "tests/workerd/auth/issuer/wrangler.jsonc" }); // feature:auth

export const SERVED = { protocol: "https", with: COMPANIONS } satisfies Pick<ServeWorkerOptions, "protocol" | "with">;

/** `wrangler.jsonc`'s `name` under the `test` environment the harness serves. */
export const APP = "forge-starter-test";
