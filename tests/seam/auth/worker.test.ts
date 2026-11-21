import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";

import { createChallengeStore, createFactorStore, createTotpAppFactor, importAuthKeyRing } from "@y-core/forge/auth";
import { createD1Client } from "@y-core/forge/storage/db";
import { captureLogs, mockExecutionContext } from "@y-core/forge/testing";
import { openBunD1 } from "@y-core/forge/testing/d1/bun";
import type { TestD1 } from "@y-core/forge/testing/d1/bun";

import type { AppEnv } from "../../../src/app/types";
import workerModule, { createScheduled } from "../../../src/worker";
import { AUTH_KEY_RING } from "../../env";
import { app, quietChannels } from "../app";
import { createMinimumEnv } from "../bindings";

const MINIMUM_ENV = createMinimumEnv();

describe("the auth slice on the worker module", () => {
  it("adds the scheduled entry point beside fetch", () => {
    expect(typeof workerModule.scheduled).toBe("function");
  });

  it("serves a request on the minimum environment", async () => {
    const res = await app.request("/", {}, MINIMUM_ENV);
    expect(res.status).toBe(200);
  });

  // Auth degraded into a no-op guard is worse than auth refusing (`BOUNDARIES.md` §5).
  it("refuses to serve rather than degrading when the session secret is absent", async () => {
    const { SESSION_SECRET: _absent, ...env } = MINIMUM_ENV as unknown as Record<string, unknown>;

    const res = await app.request("/", {}, env as unknown as AppEnv);

    expect(res.status).toBe(500);
  });

  // Real SQLite over this repository's own migration, so the database decides what survives rather
  // than a statement copied out of the library.
  it("reclaims the expired challenge and nonce rows on a scheduled run, and leaves the live ones", async () => {
    const db = await openBunD1();
    const past = Date.now() - 60_000;
    const future = Date.now() + 60_000;
    await db.binding.exec(`INSERT INTO auth_challenges (key, value, expires_at) VALUES ('stale', 'x', ${past}), ('live', 'x', ${future})`);
    await db.binding.exec(`INSERT INTO auth_nonces (key, expires_at) VALUES ('stale', ${past}), ('live', ${future})`);

    await createScheduled(quietChannels)(
      {} as ScheduledController,
      { ...MINIMUM_ENV, DB: db.binding } as unknown as AppEnv,
      mockExecutionContext(),
    );

    expect((await db.rows<{ key: string }>("SELECT key FROM auth_challenges")).map((row) => row.key)).toEqual(["live"]);
    expect((await db.rows<{ key: string }>("SELECT key FROM auth_nonces")).map((row) => row.key)).toEqual(["live"]);
    await db.dispose();
  });

  it("leaves a database with nothing expired untouched, so the case above is a purge and not a wipe", async () => {
    const db = await openBunD1();
    const future = Date.now() + 60_000;
    await db.binding.exec(`INSERT INTO auth_challenges (key, value, expires_at) VALUES ('live', 'x', ${future})`);
    await db.binding.exec(`INSERT INTO auth_nonces (key, expires_at) VALUES ('live', ${future})`);

    await createScheduled(quietChannels)(
      {} as ScheduledController,
      { ...MINIMUM_ENV, DB: db.binding } as unknown as AppEnv,
      mockExecutionContext(),
    );

    expect((await db.rows("SELECT key FROM auth_challenges")).length).toBe(1);
    expect((await db.rows("SELECT key FROM auth_nonces")).length).toBe(1);
    await db.dispose();
  });

  /** The `auth.purge.incomplete` records one scheduled run over `db` logs. */
  async function purgeWarnings(db: TestD1) {
    const capture = captureLogs();
    await createScheduled(() => [capture.channel])(
      {} as ScheduledController,
      { ...MINIMUM_ENV, DB: db.binding } as unknown as AppEnv,
      mockExecutionContext(),
    );
    return capture.records.filter((record) => record.message === "auth.purge.incomplete");
  }

  // A trigger refusing the delete as a CHECK is what an app key blocking the purge looks like, and
  // the one refusal the purge reports as blocked rather than failing the run.
  it("logs the table a constraint blocked, and that rows are left, rather than failing the run", async () => {
    const db = await openBunD1();
    await db.binding.exec(`INSERT INTO auth_challenges (key, value, expires_at) VALUES ('stale', 'x', ${Date.now() - 60_000})`);
    await db.binding.exec(
      "CREATE TRIGGER hold_challenges BEFORE DELETE ON auth_challenges BEGIN SELECT RAISE(ABORT, 'CHECK constraint failed: held'); END",
    );

    const warnings = await purgeWarnings(db);
    await db.dispose();

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ level: "warn", data: { blocked: ["challenges"], complete: false } });
  });

  it("logs no warning for a run that purged everything lapsed", async () => {
    const db = await openBunD1();
    await db.binding.exec(`INSERT INTO auth_challenges (key, value, expires_at) VALUES ('stale', 'x', ${Date.now() - 60_000})`);

    const warnings = await purgeWarnings(db);
    await db.dispose();

    expect(warnings).toEqual([]);
  });
});

describe("the authenticator-app secret purge on a scheduled run", () => {
  // A fixture key, not a secret: the one the ring was rotated to, so `AUTH_KEY_RING` is the retired one.
  const ROTATED_KEY = "4b7d1e9a2c5f8b0e3a6d9c2f5b8e1a4d7c0f3b6e9a2d5c8f1b4e7a0d3c6f9b2e";
  const NOW = Date.UTC(2026, 10, 22, 3, 0, 0);
  const DAY_MS = 86_400_000;
  const OWNER_ID = "01890a5d-ac96-774b-bcce-b302099a8057";
  const OWNER_KEY = OWNER_ID.replaceAll("-", "");

  beforeEach(() => {
    setSystemTime(new Date(NOW));
  });

  afterEach(() => {
    setSystemTime();
  });

  interface SecretState {
    /** The ring the secret was sealed under: the retired key alone, or the key the ring rotated to. */
    readonly sealedUnder: "retired" | "active";
    readonly idleDays: number;
    /** Days since the owner last answered with the app, for a secret enrolled long before that. */
    readonly verifiedDaysAgo?: number;
    readonly passkey?: boolean;
    readonly recoveryCode?: "unused" | "used";
  }

  /** A database holding one account with a confirmed authenticator app in `state`, sealed by forge's own enrolment. */
  async function ownerDatabase(state: SecretState) {
    const db = await openBunD1();
    const enrolledAt = NOW - state.idleDays * DAY_MS;
    await db.binding.exec(
      `INSERT INTO auth_users (id, email, email_key, email_verified_at, is_admin, created_at, updated_at)
       VALUES (unhex('${OWNER_KEY}'), 'ada@example.com', 'ada@example.com', ${enrolledAt}, 0, ${enrolledAt}, ${enrolledAt})`,
    );
    const client = createD1Client(db.binding);
    const totp = createTotpAppFactor({
      keys: await importAuthKeyRing([state.sealedUnder === "retired" ? AUTH_KEY_RING : ROTATED_KEY]),
      factors: createFactorStore(client),
      challenges: createChallengeStore(client),
      issuer: "Forge Studio",
      account: () => "ada@example.com",
    });
    const begun = await totp.beginEnrolment(OWNER_ID, enrolledAt);
    if (!begun.ok) throw new Error(`fixture: the enrolment was refused (${begun.error})`);
    const verifiedAt = state.verifiedDaysAgo === undefined ? "NULL" : String(NOW - state.verifiedDaysAgo * DAY_MS);
    await db.binding.exec(`UPDATE auth_factors SET confirmed_at = ${enrolledAt}, last_verified_at = ${verifiedAt} WHERE kind = 'totp-app'`);
    if (state.passkey === true) {
      await db.binding.exec(
        `INSERT INTO auth_factors (id, user_id, kind, confirmed_at, created_at, updated_at)
         VALUES (randomblob(16), unhex('${OWNER_KEY}'), 'passkey', ${enrolledAt}, ${enrolledAt}, ${enrolledAt})`,
      );
    }
    if (state.recoveryCode !== undefined) {
      await db.binding.exec(
        `INSERT INTO auth_recovery_codes (id, user_id, code_hash, staged, used_at, created_at)
         VALUES (randomblob(16), unhex('${OWNER_KEY}'), randomblob(32), 0, ${state.recoveryCode === "used" ? NOW - DAY_MS : "NULL"}, ${enrolledAt})`,
      );
    }
    return db;
  }

  /** The env of a deployment whose auth ring was rotated, the retired key kept on it to open what it sealed. */
  function rotatedEnv(binding: TestD1["binding"]): AppEnv {
    return { ...MINIMUM_ENV, AUTH_KEY_RING: `${ROTATED_KEY},${AUTH_KEY_RING}`, DB: binding } as unknown as AppEnv;
  }

  /** Runs the scheduled handler over `db`, answering the factor kinds left and every `auth.totp-purge` record it logged. */
  async function scheduledRun(db: TestD1) {
    const capture = captureLogs();
    await createScheduled(() => [capture.channel])({} as ScheduledController, rotatedEnv(db.binding), mockExecutionContext());
    const kinds = (await db.rows<{ kind: string }>("SELECT kind FROM auth_factors ORDER BY kind")).map((row) => row.kind);
    await db.dispose();
    const records = capture.records.filter((record) => record.message === "auth.totp-purge");
    return { kinds, records };
  }

  it("deletes a retired-key secret idle for 91 days whose owner also holds a passkey, and keeps the passkey", async () => {
    const { kinds, records } = await scheduledRun(await ownerDatabase({ sealedUnder: "retired", idleDays: 91, passkey: true }));

    expect(kinds).toEqual(["passkey"]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ level: "info", data: { purged: 1, kept: 0 } });
  });

  it("deletes a retired-key secret idle for 91 days whose owner holds an unused recovery code", async () => {
    const { kinds, records } = await scheduledRun(await ownerDatabase({ sealedUnder: "retired", idleDays: 91, recoveryCode: "unused" }));

    expect(kinds).toEqual([]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ data: { purged: 1, kept: 0 } });
  });

  it("keeps a retired-key secret idle for 89 days, inside the window", async () => {
    const { kinds, records } = await scheduledRun(await ownerDatabase({ sealedUnder: "retired", idleDays: 89, passkey: true }));

    expect(kinds).toEqual(["passkey", "totp-app"]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ data: { purged: 0, kept: 0 } });
  });

  it("keeps a retired-key secret enrolled 200 days ago that its owner answered with 89 days ago", async () => {
    const { kinds, records } = await scheduledRun(
      await ownerDatabase({ sealedUnder: "retired", idleDays: 200, verifiedDaysAgo: 89, passkey: true }),
    );

    expect(kinds).toEqual(["passkey", "totp-app"]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ data: { purged: 0, kept: 0 } });
  });

  it("keeps a secret sealed under the active key, however long idle", async () => {
    const { kinds, records } = await scheduledRun(await ownerDatabase({ sealedUnder: "active", idleDays: 200, passkey: true }));

    expect(kinds).toEqual(["passkey", "totp-app"]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ data: { purged: 0, kept: 0 } });
  });

  it("keeps a retired-key secret that is its owner's only second factor, and counts it as kept", async () => {
    const { kinds, records } = await scheduledRun(await ownerDatabase({ sealedUnder: "retired", idleDays: 91 }));

    expect(kinds).toEqual(["totp-app"]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ data: { purged: 0, kept: 1 } });
  });

  it("keeps a retired-key secret whose owner's only recovery code is spent", async () => {
    const { kinds, records } = await scheduledRun(await ownerDatabase({ sealedUnder: "retired", idleDays: 91, recoveryCode: "used" }));

    expect(kinds).toEqual(["totp-app"]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ data: { purged: 0, kept: 1 } });
  });

  it("fails the scheduled run when the store refuses the purge", async () => {
    const db = await ownerDatabase({ sealedUnder: "retired", idleDays: 91, passkey: true });
    const refusing = { ...db.binding, batch: async () => Promise.reject(new Error("D1_ERROR: Network connection lost.")) };

    const run = createScheduled(quietChannels)({} as ScheduledController, rotatedEnv(refusing), mockExecutionContext());

    await expect(run).rejects.toMatchObject({ code: "unavailable", operation: "factors.purgeStaleTotpSecrets" });
    await db.dispose();
  });
});
