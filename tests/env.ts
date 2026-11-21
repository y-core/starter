import { TURNSTILE_TEST_KEYS } from "@y-core/forge/testing/form";

// Fixture values rather than secrets — hex of the shape the config schema demands, declared once so
// widening the key ring or rotating a fixture is one edit rather than one per spec.
export const CSRF_SECRET = "de7bf4aef360e3a4c3254c9cec7e45d0f1fd98cc2219c62b5b07e826ba1bcc6e";
export const SESSION_SECRET = "6f2b4a7c0d3e5f7a9b1c3d5e9c1c1c5f57bd50b8b2df5b6d5a51c5cb3a8e9d1e"; // feature:auth
export const ADMIN_APPROVAL_CODE = "3d5e9c1c1c5f57bd50b8b2df5b6d5a51c5cb3a8e9d1e6f2b4a7c0d3e5f7a9b1c"; // feature:auth
export const AUTH_KEY_RING = "9c1c1c5f57bd50b8b2df5b6d5a51c5cb3a8e9d1e6f2b4a7c0d3e5f7a9b1c3d5e"; // feature:auth
export const SHOWCASE_SIGNED_URL_KEY_RING = "4b8e2f6a1c9d3e7f5a0b2c4d6e8f1a3b5c7d9e0f2a4b6c8d0e1f3a5b7c9d2e4f"; // feature:showcase
export const SHOWCASE_WEBHOOK_SECRET = "whsec_AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA="; // feature:showcase

// `SITE_ORIGIN` is deliberately absent: every suite points it at the origin it actually drives, and
// a shared default would silently outrank the one a spec meant to set.
/** Every configured scalar `AppConfigSchema` demands, so a new one is one edit here. */
export const CONFIG_ENV: Record<string, string> = { CSRF_SECRET };
Object.assign(CONFIG_ENV, { AUTH_KEY_RING, SESSION_SECRET, ADMIN_APPROVAL_CODE }); // feature:auth
Object.assign(CONFIG_ENV, { D1_DATABASE_ID: "db_local" }); // feature:db
Object.assign(CONFIG_ENV, { EMAIL_API_KEY: "test-api-key", EMAIL_FROM: "from@example.com", EMAIL_TO: "to@example.com" }); // feature:email
Object.assign(CONFIG_ENV, { TURNSTILE_SECRET_KEY: "test-ts-key", TURNSTILE_SITE_KEY: "test-site-key" }); // feature:turnstile
Object.assign(CONFIG_ENV, { SHOWCASE_SIGNED_URL_KEY_RING, SHOWCASE_WEBHOOK_SECRET }); // feature:showcase

/** The origins beside `'self'` the production CSP admits to script-src, connect-src and frame-src: Cloudflare's published Turnstile origin, while that slice is kept. */
export const WIDGET_ORIGINS: string[] = [];
WIDGET_ORIGINS.push("https://challenges.cloudflare.com"); // feature:turnstile
// feature:turnstile:begin

/** Cloudflare's published always-pass Turnstile keys over `CONFIG_ENV`, whose fixed siteverify hostname only a `forge cf dev` build accepts. */
export const TURNSTILE_TESTING_ENV: Record<string, string> = {
  ...CONFIG_ENV,
  TURNSTILE_SECRET_KEY: TURNSTILE_TEST_KEYS.secret.pass,
  TURNSTILE_SITE_KEY: TURNSTILE_TEST_KEYS.site.pass,
};
// feature:turnstile:end
