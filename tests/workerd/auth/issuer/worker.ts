import type { AuthBackChannelService } from "@y-core/forge/auth/issuer";
import { createAuthBackChannelEntrypoint } from "@y-core/forge/auth/issuer";
import { createFakeAuthBackChannel } from "@y-core/forge/testing";
import { WorkerEntrypoint } from "cloudflare:workers";

import { fixtures } from "../../../../src/app/secrets.fixtures";
import { CLIENT_ID } from "./client";

// Built on the first call, not at load: the fake reads its step-up time off the clock, which workerd holds at zero outside a request.
let backChannel: AuthBackChannelService | undefined;

function serve(): AuthBackChannelService {
  backChannel ??= createFakeAuthBackChannel({ clientId: CLIENT_ID, clientSecret: fixtures.AUTH_CLIENT_SECRET, role: "admin" }).binding;
  return backChannel;
}

/** The auth host's back channel over RPC: it redeems any code for an administrator's child session, and resolves and revokes the children it holds. */
/* dead-code-allow: unused-export — workerd resolves it by name, as the `entrypoint` of `wrangler.jsonc`'s `env.test` `AUTH` binding */
export const AuthBackChannel = createAuthBackChannelEntrypoint<Record<string, unknown>>(WorkerEntrypoint, {
  token: (input, call) => serve().token(input, call),
  resolve: (input, call) => serve().resolve(input, call),
  revoke: (input, call) => serve().revoke(input, call),
  deletions: (input, call) => serve().deletions(input, call),
  userExists: (input, call) => serve().userExists(input, call),
});

export default { fetch: () => new Response("Not Found", { status: 404 }) } satisfies ExportedHandler;
