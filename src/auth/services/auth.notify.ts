import type { AuthNotifier } from "@y-core/forge/auth";
import { ok } from "@y-core/forge/result";

// The address, code and link are left out: the revealing notifier is `auth.notify.dev.ts`, which
// only `src/app/relax.dev.ts` imports.
/** Builds the PoC `AuthNotifier`, which logs that a message was sent instead of mailing it. @public */
export function createConsoleNotifier(): AuthNotifier {
  return {
    send(message) {
      console.log("auth.notify", message.kind === "security-event" ? { kind: message.kind } : { kind: message.kind, expiresAt: message.expiresAt });
      return Promise.resolve(ok());
    },
  };
}
