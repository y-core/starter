import type { AuthBackChannelDeletionsInput, AuthBackChannelSession, AuthBackChannelTokenInput } from "@y-core/forge/auth";
import type { AuthBackChannelBinding } from "@y-core/forge/auth/relying";
import { ok } from "@y-core/forge/result";
import { WorkerEntrypoint } from "cloudflare:workers";

const children = new Set<string>();

const hashKey = (tokenHash: Uint8Array): string => Array.from(tokenHash, (byte) => byte.toString(16).padStart(2, "0")).join("");

function adminSession(key: string): AuthBackChannelSession {
  return {
    user: { id: "01920000-0000-7000-8000-00000000000a", email: "ada@example.com" },
    role: "admin",
    session: { id: "s1", signedInAt: 1, expiresAt: 4_102_444_800_000, lastSeenAt: 1, stepUpAt: Date.now(), stepUpKind: "passkey", device: null },
    clientSession: { id: `child-${key.slice(0, 6)}`, signedInAt: 1, lastSeenAt: 1 },
  };
}

/** The auth host's back channel over RPC: it redeems any code for an administrator's child session, and resolves and revokes the children it holds. */
export class AuthBackChannel extends WorkerEntrypoint implements AuthBackChannelBinding {
  async token(input: AuthBackChannelTokenInput): ReturnType<AuthBackChannelBinding["token"]> {
    const key = hashKey(input.tokenHash);
    children.add(key);
    return ok(adminSession(key));
  }

  async resolve(input: Parameters<AuthBackChannelBinding["resolve"]>[0]): ReturnType<AuthBackChannelBinding["resolve"]> {
    const key = hashKey(input.tokenHash);
    return ok(children.has(key) ? adminSession(key) : null);
  }

  async revoke(input: Parameters<AuthBackChannelBinding["revoke"]>[0]): ReturnType<AuthBackChannelBinding["revoke"]> {
    return ok({ revoked: children.delete(hashKey(input.tokenHash)) });
  }

  async deletions(input: AuthBackChannelDeletionsInput): ReturnType<AuthBackChannelBinding["deletions"]> {
    return ok({ deletions: [], cursor: input.after, more: false, oldest: 0 });
  }

  async userExists(): ReturnType<AuthBackChannelBinding["userExists"]> {
    return ok({ exists: true });
  }
}

export default { fetch: () => new Response("Not Found", { status: 404 }) } satisfies ExportedHandler;
