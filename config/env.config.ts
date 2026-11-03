/** The env policy `forge cf gen env` loads: the vars set only in the dashboard, which `wrangler.jsonc` cannot declare. */
import { defineEnvConfig } from "@y-core/forge/tooling/cf";

// Unset keeps the site out of search engines; a deployment opts in from the dashboard.
export default defineEnvConfig({ optional: new Set(["SITE_INDEXABLE"]) });
