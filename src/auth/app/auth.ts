import { createAuthRelyingServices, syncAuthDeletions } from "@y-core/forge/auth/relying";
import type { AuthDeletionSyncReport, AuthRelyingServices } from "@y-core/forge/auth/relying";
import { importKeyRing } from "@y-core/forge/crypto/keyring";
import type { KeyRingResolver } from "@y-core/forge/crypto/keyring";
import { createLogger } from "@y-core/forge/logging";
import type { LogChannel, Logger } from "@y-core/forge/logging";
import { createAnonymousSession } from "@y-core/forge/session";
import type { SessionMiddleware } from "@y-core/forge/session";
import { createD1Client, sql } from "@y-core/forge/storage/db";
import type { D1Client } from "@y-core/forge/storage/db";

import { configStore } from "../../app/config";
import type { AppEnv } from "../../app/types";

const resolveSessionRing: KeyRingResolver<AppEnv> = (env) => importKeyRing(configStore.get(env).security.appKey);

// The auth host holds what can be revoked, so the cookie carries only this app's own session token.
/** The signed session every auth guard and route reads. */
export const authSessionGuard: SessionMiddleware = createAnonymousSession<AppEnv>({ storage: "cookie", ring: resolveSessionRing });

/** What this app signs its visitors in against: the auth host's origin and the services that resolve each session over `AUTH`. */
export interface AuthRelying {
  readonly issuer: string;
  readonly services: AuthRelyingServices<AppEnv>;
}

/** Builds the relying half of central auth from an env's validated config; the issuer and client id are vars, so it needs one. */
export function createAuthRelying(env: AppEnv): AuthRelying {
  const { issuer, clientId } = configStore.get(env).auth;
  const services = createAuthRelyingServices<AppEnv>({
    binding: (c) => c.env.AUTH,
    clientId,
    clientSecret: (c) => configStore.get(c.env).auth.clientSecret,
  });
  return { issuer, services };
}

async function pull(env: AppEnv, db: D1Client, logger: Logger): Promise<AuthDeletionSyncReport> {
  const { clientId, clientSecret } = configStore.get(env).auth;
  return syncAuthDeletions({ binding: env.AUTH, clientId, clientSecret, db, logger, onDeletions: () => undefined });
}

async function skipGap(db: D1Client, oldest: number): Promise<void> {
  const moved = await db.execute(
    sql`INSERT INTO auth_deletion_cursor (id, last_seq, updated_at) VALUES (1, ${oldest - 1}, ${Date.now()})
        ON CONFLICT (id) DO UPDATE SET last_seq = excluded.last_seq, updated_at = excluded.updated_at
        WHERE excluded.last_seq > auth_deletion_cursor.last_seq`,
  );
  if (!moved.ok) throw moved.error;
}

// Throws on a failed run, so the cron reads as failed; the cursor stays where the last handled page left it.
/** Pulls the auth host's account deletions from this app's cursor, driven by the worker's scheduled handler. */
export async function pullAuthDeletions(env: AppEnv, logChannels: LogChannel[]): Promise<void> {
  const logger = createLogger("auth", { channels: logChannels, minLevel: "info" });
  try {
    const db = createD1Client(env.DB, { logger });
    let report = await pull(env, db, logger);
    // No table here holds a `user_id`, so neither a deletion nor a pruned feed leaves rows to reconcile.
    if (report.status === "failed" && report.failedAt === "gap" && report.oldest !== undefined) {
      await skipGap(db, report.oldest);
      report = await pull(env, db, logger);
    }
    if (report.status === "failed") throw new Error(`auth deletion pull failed at ${report.failedAt ?? "an unknown stage"}`);
  } finally {
    await logger.flush();
  }
}
