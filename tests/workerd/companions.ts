/** The workers every spec serves beside the app, one per service binding `wrangler.jsonc` declares. */
export const COMPANIONS: { config: string }[] = [];
COMPANIONS.push({ config: "tests/workerd/auth/issuer/wrangler.jsonc" }); // feature:auth
