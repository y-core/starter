import type { AuthNotifier } from "@y-core/forge/auth";
import { ok } from "@y-core/forge/result";

// A code nothing delivers is a sign-in nobody can finish locally, so a `forge cf dev` build prints it.
/** The console notifier that prints each message's address, code and link. */
export function createRevealingConsoleNotifier(): AuthNotifier {
  return {
    send(message) {
      console.log("auth.notify", { kind: message.kind, expiresAt: message.expiresAt, to: message.to, code: message.code, url: message.url });
      return Promise.resolve(ok());
    },
  };
}
