import { createFakeAuthBackChannel } from "@y-core/forge/testing";
import type { FakeAuthBackChannel, FakeAuthBackChannelOptions } from "@y-core/forge/testing";

import { CONFIG_ENV } from "../../env";

export const ISSUER = CONFIG_ENV.AUTH_ISSUER ?? "";

export const accountUrl = `${ISSUER}/account?client=${CONFIG_ENV.AUTH_CLIENT_ID ?? ""}`;

export function createAuthHost(options: Partial<FakeAuthBackChannelOptions> = {}): FakeAuthBackChannel {
  return createFakeAuthBackChannel({ clientId: CONFIG_ENV.AUTH_CLIENT_ID ?? "", clientSecret: CONFIG_ENV.AUTH_CLIENT_SECRET ?? "", ...options });
}
