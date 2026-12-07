/** The env policy `forge cf gen env` loads: the vars set only in the dashboard, which `wrangler.jsonc` cannot declare. */
import { defineEnvConfig } from "@y-core/forge/tooling/cf";

// Unset keeps the site out of search engines; a deployment opts in from the dashboard. `SITE_ORIGIN`
// falls through to the literal in `src/app/config.ts`, and `forge cf dev` sets it to the origin it serves.
export default defineEnvConfig({ optional: new Set(["SITE_INDEXABLE", "SITE_ORIGIN"]) });
