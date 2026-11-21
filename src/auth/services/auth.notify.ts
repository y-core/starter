import type { AuthNotifier } from "@y-core/forge/auth";
import { createLogger } from "@y-core/forge/logging";
import type { LogChannel } from "@y-core/forge/logging";
import { ok } from "@y-core/forge/result";

// The address, code and link are left out: the revealing notifier is `auth.notify.dev.ts`, which
// only `src/app/relax.dev.ts` imports.
/** Builds the PoC `AuthNotifier`, which logs to `channels` that a message was sent instead of mailing it. @public */
export function createConsoleNotifier(channels: LogChannel[]): AuthNotifier {
  const logger = createLogger("auth", { channels });
  return {
    async send(message) {
      logger.info("auth.notify", message.kind === "security-event" ? { kind: message.kind } : { kind: message.kind, expiresAt: message.expiresAt });
      await logger.flush();
      return ok();
    },
  };
}
