import type { AuthNotifier } from "@y-core/forge/auth";
import { createLogger } from "@y-core/forge/logging";
import type { LogChannel } from "@y-core/forge/logging";
import { ok } from "@y-core/forge/result";

// A code nothing delivers is a sign-in nobody can finish locally, so a `forge cf dev` build logs it.
// Forge's default redaction rather than the app's, which masks `code`: this record exists to show it.
/** The notifier that logs to `channels` each message's address and what it carries: the code, the link, or the notice's type. */
export function createRevealingConsoleNotifier(channels: LogChannel[]): AuthNotifier {
  const logger = createLogger("auth", { channels });
  return {
    async send(message) {
      switch (message.kind) {
        case "otp":
          logger.info("auth.notify", { kind: message.kind, to: message.to, code: message.code, expiresAt: message.expiresAt });
          break;
        case "email-change":
        case "otp-unlock":
          // `link` rather than `url`: forge drops the query, and so the token, from a value under a `url` key.
          logger.info("auth.notify", { kind: message.kind, to: message.to, link: message.url, expiresAt: message.expiresAt });
          break;
        case "security-event":
          logger.info("auth.notify", { kind: message.kind, to: message.to, type: message.notice.type });
          break;
      }
      await logger.flush();
      return ok();
    },
  };
}
