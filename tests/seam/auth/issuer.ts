import type { AuthBackChannelBinding, AuthBackChannelSession } from "@y-core/forge/auth/relying";
import { err, ok } from "@y-core/forge/result";

/** How the fake answers a `token` call: a session, a refusal, an outage or a call that never settles. */
export type FakeTokenAnswer = "session" | "invalid_grant" | "invalid_client" | "down" | "hang";

/** One call the fake received: its method and the credentials it carried. */
export interface FakeIssuerCall {
  readonly method: keyof AuthBackChannelBinding;
  readonly clientId: string;
  readonly clientSecret: string;
}

/** The user every redeemed code signs in as. */
export const FAKE_USER = { id: "01920000-0000-7000-8000-00000000000a", email: "ada@example.com" } as const;

const hashKey = (tokenHash: Uint8Array): string => Array.from(tokenHash, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** A stand-in for the auth host's back channel: it redeems any code for a child session with `state.role`, resolves and revokes the children it holds, serves an empty feed whose oldest tombstone is `state.oldest`, and records every call. */
export function createFakeIssuer() {
  const calls: FakeIssuerCall[] = [];
  const children = new Set<string>();
  const state = {
    role: "member",
    token: "session" as FakeTokenAnswer,
    resolve: "ok" as "ok" | "down",
    revoke: "ok" as "ok" | "down",
    deletions: "ok" as "ok" | "down",
    oldest: 0,
    stepUpAt: Date.now(),
  };
  const answer = (key: string): AuthBackChannelSession => ({
    user: FAKE_USER,
    role: state.role,
    session: {
      id: "s1",
      signedInAt: 1,
      expiresAt: 4_102_444_800_000,
      lastSeenAt: 1,
      stepUpAt: state.stepUpAt,
      stepUpKind: "passkey",
      device: null,
    },
    clientSession: { id: `child-${key.slice(0, 6)}`, signedInAt: 1, lastSeenAt: 1 },
  });
  const record = (method: keyof AuthBackChannelBinding, input: { clientId: string; clientSecret: string }) => {
    calls.push({ method, clientId: input.clientId, clientSecret: input.clientSecret });
  };
  const binding: AuthBackChannelBinding = {
    async token(input) {
      record("token", input);
      if (state.token === "hang") return new Promise(() => {});
      if (state.token === "down") return err("unavailable");
      if (state.token !== "session") return err(state.token);
      const key = hashKey(input.tokenHash);
      children.add(key);
      return ok(answer(key));
    },
    async resolve(input) {
      record("resolve", input);
      if (state.resolve === "down") return err("unavailable");
      const key = hashKey(input.tokenHash);
      return ok(children.has(key) ? answer(key) : null);
    },
    async revoke(input) {
      record("revoke", input);
      if (state.revoke === "down") return err("unavailable");
      return ok({ revoked: children.delete(hashKey(input.tokenHash)) });
    },
    async deletions(input) {
      record("deletions", input);
      if (state.deletions === "down") return err("unavailable");
      return ok({ deletions: [], cursor: input.after, more: false, oldest: input.after + 1 < state.oldest ? state.oldest : 0 });
    },
    async userExists(input) {
      record("userExists", input);
      return ok({ exists: true });
    },
  };
  return { binding, calls, children, state };
}
