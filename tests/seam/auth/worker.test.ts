import { describe, expect, it } from "bun:test";

import { mockExecutionContext } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import worker, { app } from "../../../src/worker";
import { CONFIG_ENV } from "../../env";
import { createTestBindings } from "../bindings";
import { sqliteD1 } from "./sqlite-d1";

const MOCK_ASSETS = { fetch: async () => new Response("", { status: 200 }) } as unknown as Fetcher;

const MINIMUM_ENV = { ASSETS: MOCK_ASSETS, SITE_ORIGIN: "https://example.com", ...CONFIG_ENV, ...createTestBindings() } as unknown as AppEnv;

describe("the auth slice on the worker module", () => {
  it("adds the scheduled entry point beside fetch", () => {
    expect(typeof worker.scheduled).toBe("function");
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
    const db = sqliteD1();
    const past = Date.now() - 60_000;
    const future = Date.now() + 60_000;
    await db.exec(`INSERT INTO auth_challenges (key, value, expires_at) VALUES ('stale', 'x', ${past}), ('live', 'x', ${future})`);
    await db.exec(`INSERT INTO auth_nonces (key, expires_at) VALUES ('stale', ${past}), ('live', ${future})`);

    await worker.scheduled({} as ScheduledController, { ...MINIMUM_ENV, DB: db } as unknown as AppEnv, mockExecutionContext());

    expect(db.rows<{ key: string }>("SELECT key FROM auth_challenges").map((row) => row.key)).toEqual(["live"]);
    expect(db.rows<{ key: string }>("SELECT key FROM auth_nonces").map((row) => row.key)).toEqual(["live"]);
    db.close();
  });

  it("leaves a database with nothing expired untouched, so the case above is a purge and not a wipe", async () => {
    const db = sqliteD1();
    const future = Date.now() + 60_000;
    await db.exec(`INSERT INTO auth_challenges (key, value, expires_at) VALUES ('live', 'x', ${future})`);
    await db.exec(`INSERT INTO auth_nonces (key, expires_at) VALUES ('live', ${future})`);

    await worker.scheduled({} as ScheduledController, { ...MINIMUM_ENV, DB: db } as unknown as AppEnv, mockExecutionContext());

    expect(db.rows("SELECT key FROM auth_challenges").length).toBe(1);
    expect(db.rows("SELECT key FROM auth_nonces").length).toBe(1);
    db.close();
  });

  /** The `auth.purge.incomplete` records one scheduled run over `db` logs, parsed. */
  async function purgeWarnings(db: ReturnType<typeof sqliteD1>): Promise<Record<string, unknown>[]> {
    const lines: string[] = [];
    const savedLog = console.log;
    console.log = (...args: unknown[]) => lines.push(args.map(String).join(" "));
    try {
      await worker.scheduled({} as ScheduledController, { ...MINIMUM_ENV, DB: db } as unknown as AppEnv, mockExecutionContext());
    } finally {
      console.log = savedLog;
    }
    return lines.filter((line) => line.includes("auth.purge.incomplete")).map((line) => JSON.parse(line) as Record<string, unknown>);
  }

  // A trigger refusing the delete as a CHECK is what an app key blocking the purge looks like, and
  // the one refusal the purge reports as blocked rather than failing the run.
  it("logs the table a constraint blocked, and that rows are left, rather than failing the run", async () => {
    const db = sqliteD1();
    await db.exec(`INSERT INTO auth_challenges (key, value, expires_at) VALUES ('stale', 'x', ${Date.now() - 60_000})`);
    await db.exec(
      "CREATE TRIGGER hold_challenges BEFORE DELETE ON auth_challenges BEGIN SELECT RAISE(ABORT, 'CHECK constraint failed: held'); END",
    );

    const warnings = await purgeWarnings(db);
    db.close();

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ blocked: ["challenges"], complete: false });
  });

  it("logs no warning for a run that purged everything lapsed", async () => {
    const db = sqliteD1();
    await db.exec(`INSERT INTO auth_challenges (key, value, expires_at) VALUES ('stale', 'x', ${Date.now() - 60_000})`);

    const warnings = await purgeWarnings(db);
    db.close();

    expect(warnings).toEqual([]);
  });
});
