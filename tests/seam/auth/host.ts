import { createFakeAuthBackChannel } from "@y-core/forge/testing";
import type { FakeAuthBackChannel, FakeAuthBackChannelOptions } from "@y-core/forge/testing";

import { CONFIG_ENV } from "../../env";

/** The issuer `CONFIG_ENV` names, which every redirect to the auth host targets. */
export const ISSUER = CONFIG_ENV.AUTH_ISSUER ?? "";

/** The auth host's account page the kit links to, naming this client so the page offers the way back. */
export const ACCOUNT_URL = `${ISSUER}/account?client=${CONFIG_ENV.AUTH_CLIENT_ID ?? ""}`;

/** Forge's fake back channel, admitting this app's fixture client credentials. */
export function createAuthHost(options: Partial<FakeAuthBackChannelOptions> = {}): FakeAuthBackChannel {
  return createFakeAuthBackChannel({ clientId: CONFIG_ENV.AUTH_CLIENT_ID ?? "", clientSecret: CONFIG_ENV.AUTH_CLIENT_SECRET ?? "", ...options });
}
