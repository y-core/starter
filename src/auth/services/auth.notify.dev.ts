import type { AuthNotifier } from "@y-core/forge/auth";
import { ok } from "@y-core/forge/result";

// A code nothing delivers is a sign-in nobody can finish locally, so a `forge cf dev` build prints it.
/** The console notifier that prints each message's address and what it carries: the code, the link, or the notice's type. */
export function createRevealingConsoleNotifier(): AuthNotifier {
  return {
    send(message) {
      switch (message.kind) {
        case "otp":
          console.log("auth.notify", { kind: message.kind, to: message.to, code: message.code, expiresAt: message.expiresAt });
          break;
        case "email-change":
          console.log("auth.notify", { kind: message.kind, to: message.to, url: message.url, expiresAt: message.expiresAt });
          break;
        case "security-event":
          console.log("auth.notify", { kind: message.kind, to: message.to, type: message.notice.type });
          break;
      }
      return Promise.resolve(ok());
    },
  };
}
