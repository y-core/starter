import type { ServeWorkerOptions } from "@y-core/forge/testing/harness";

const COMPANIONS: { config: string }[] = [];
COMPANIONS.push({ config: "tests/workerd/auth/issuer/wrangler.jsonc" }); // feature:auth

/** What every spec serves the app with: its companions, over https. */
export const SERVED = { protocol: "https", with: COMPANIONS } satisfies Pick<ServeWorkerOptions, "protocol" | "with">;

/** The app's served name, which `served.fetchWorker` dispatches to: `wrangler.jsonc`'s `name` under the `test` environment the harness serves. */
export const APP = "forge-starter-test";
