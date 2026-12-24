import type { SecretFixtures } from "@y-core/forge/config";

import type { secrets } from "./secrets";

// Turnstile's secret is Cloudflare's always-pass testing secret, which only an armed build accepts: the
// browser suite's `forge cf dev --tests` is one. Its site key is a placeholder, since a test needs only a value present.
export const fixtures = {
  APP_KEY_A: "de7bf4aef360e3a4c3254c9cec7e45d0f1fd98cc2219c62b5b07e826ba1bcc6e",
  APP_KEY_B: "6f2b4a7c0d3e5f7a9b1c3d5e9c1c1c5f57bd50b8b2df5b6d5a51c5cb3a8e9d1e",
  AUTH_CLIENT_SECRET: "c3RhcnRlci1maXh0dXJlLWNsaWVudC1zZWNyZXQtMzI", // feature:auth
  // feature:email:begin
  EMAIL_API_KEY: "test-api-key",
  DEV_MAILBOX_TOKEN: "3d9a6f1c8e2b7d4a0f5c9e1b6a3d8f2c7e4b9a1d6f0c3e8b5a2d7f4c9e1b6a3d",
  // feature:email:end
  // feature:turnstile:begin
  TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
  TURNSTILE_SITE_KEY: "test-site-key",
  // feature:turnstile:end
  SHOWCASE_WEBHOOK_SECRET: "whsec_AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA=", // feature:showcase
  HEALTH_SECRET: "4b8e2f6a1c9d3e7f5a0b2c4d6e8f1a3b5c7d9e0f2a4b6c8d0e1f3a5b7c9d2e4f",
} satisfies SecretFixtures<typeof secrets.definitions>;
