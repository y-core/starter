import { TURNSTILE_TEST_KEYS } from "@y-core/forge/testing/form";

import FIXTURES from "../src/app/secrets.fixtures";

/** The active `APP_KEY` slot's fixture key, which every CSRF token a spec mints is signed under. */
export const APP_KEY = FIXTURES.APP_KEY_A;
/** Both `APP_KEY` slots, active first, as `secret("APP_KEY")` resolves them under `APP_KEY_ACTIVE: "A"`. */
export const APP_KEY_SLOTS = [FIXTURES.APP_KEY_A, FIXTURES.APP_KEY_B] as const;
export const AUTH_KEY = FIXTURES.AUTH_KEY_A; // feature:auth
export const ADMIN_APPROVAL_CODE = FIXTURES.ADMIN_APPROVAL_CODE; // feature:auth
export const SHOWCASE_WEBHOOK_SECRET = FIXTURES.SHOWCASE_WEBHOOK_SECRET; // feature:showcase
/** The value an uptime monitor's `x-health-secret` header carries to the deep health route. */
export const HEALTH_SECRET = FIXTURES.HEALTH_SECRET;

// `SITE_ORIGIN` is deliberately absent: every suite points it at the origin it actually drives, and
// a shared default would silently outrank the one a spec meant to set.
/** Every configured scalar `AppConfigSchema` demands — the committed secret fixtures, each root's selector and the vars — so a new one is one edit here. */
export const CONFIG_ENV: Record<string, string> = { ...FIXTURES, APP_KEY_ACTIVE: "A" };
Object.assign(CONFIG_ENV, { AUTH_KEY_ACTIVE: "A" }); // feature:auth
Object.assign(CONFIG_ENV, { D1_DATABASE_ID: "db_local" }); // feature:db
Object.assign(CONFIG_ENV, { EMAIL_FROM: "from@example.com", EMAIL_TO: "to@example.com" }); // feature:email
// Ordinary keys over the fixtures' published testing ones, which `verifyTurnstile` throws on outside an armed build.
Object.assign(CONFIG_ENV, { TURNSTILE_SECRET_KEY: "test-ts-key", TURNSTILE_SITE_KEY: "test-site-key" }); // feature:turnstile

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
