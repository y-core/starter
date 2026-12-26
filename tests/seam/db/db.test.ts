import { afterEach, describe, expect, it, setSystemTime } from "bun:test";

import { createFakeD1, createFakeR2 } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { HEALTH_SECRET, createTestEnv } from "../../env";
import { app } from "../app";
import { backupObjects, createMinimumEnv } from "../bindings";

const MONITOR = { headers: { "x-health-secret": HEALTH_SECRET } };

function healthEnv(db: unknown): AppEnv {
  return createTestEnv({ ...createMinimumEnv(), DB: db });
}

describe("GET /api/health/deep — the DB and DB:schema checks", () => {
  it("answers 200 with DB, DB:schema and csrf all passing when no recorded fingerprint disagrees with the schema", async () => {
    const res = await app.request("/api/health/deep", MONITOR, healthEnv(createFakeD1()));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, checks: { DB: true, "DB:schema": true, "DB:backup": true, csrf: true } });
  });

  it("answers 503 with DB:schema failing and DB still passing when the recorded fingerprint has drifted", async () => {
    // warden-allow apps-code-review-substring-markup — SQL text, not markup
    const drifted = createFakeD1((sql) => (sql.includes("_forge_migrations") ? [{ fingerprint: "not-the-fingerprint-of-this-schema" }] : []));
    const res = await app.request("/api/health/deep", MONITOR, healthEnv(drifted));

    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, checks: { DB: true, "DB:schema": false, "DB:backup": true, csrf: true } });
  });
});

describe("GET /api/health — without a usable DB binding", () => {
  it("is refused with a 500 before the health route runs when the DB binding is absent", async () => {
    const { DB: _absent, ...env } = healthEnv(createFakeD1());

    const res = await app.request("/api/health", {}, createTestEnv(env));

    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
  });

  it("is refused with a 500 before the health route runs when DB is not a D1 binding", async () => {
    // An object with no prepare method: present, but the wrong shape.
    const res = await app.request("/api/health", {}, healthEnv({}));

    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
  });
});

describe("GET /api/health/deep — the DB:backup check", () => {
  const TAKEN_AT = "2026-11-20T03:00:00.000Z";

  afterEach(() => {
    setSystemTime();
  });

  async function backupCheck(objects: Record<string, string>): Promise<{ status: number; backup: boolean | undefined }> {
    const env = createTestEnv({ ...healthEnv(createFakeD1()), BACKUPS: createFakeR2(objects) });
    const res = await app.request("/api/health/deep", MONITOR, env);
    const body = (await res.json()) as { checks: Record<string, boolean> };
    return { status: res.status, backup: body.checks["DB:backup"] };
  }

  it("passes 25 hours after the newest complete backup", async () => {
    setSystemTime(new Date("2026-11-21T04:00:00.000Z"));

    expect(await backupCheck(backupObjects(TAKEN_AT))).toEqual({ status: 200, backup: true });
  });

  it("passes at exactly 26 hours after the newest complete backup", async () => {
    setSystemTime(new Date("2026-11-21T05:00:00.000Z"));

    expect(await backupCheck(backupObjects(TAKEN_AT))).toEqual({ status: 200, backup: true });
  });

  it("fails with a 503 once the newest complete backup is older than 26 hours", async () => {
    setSystemTime(new Date("2026-11-21T05:00:00.001Z"));

    expect(await backupCheck(backupObjects(TAKEN_AT))).toEqual({ status: 503, backup: false });
  });

  it("fails with a 503 when the bucket holds no backup at all", async () => {
    setSystemTime(new Date("2026-11-20T04:00:00.000Z"));

    expect(await backupCheck({})).toEqual({ status: 503, backup: false });
  });

  it("judges the newest complete backup, passing over a fresher dump that never finished", async () => {
    setSystemTime(new Date("2026-11-21T06:00:00.000Z"));
    const objects = { ...backupObjects(TAKEN_AT), ...backupObjects("2026-11-21T05:30:00.000Z", false) };

    expect(await backupCheck(objects)).toEqual({ status: 503, backup: false });
  });

  it("reads only the dumps of the configured database id", async () => {
    setSystemTime(new Date("2026-11-20T04:00:00.000Z"));
    const env = createTestEnv({ ...healthEnv(createFakeD1()), D1_DATABASE_ID: "db_other", BACKUPS: createFakeR2(backupObjects(TAKEN_AT)) });
    const res = await app.request("/api/health/deep", MONITOR, env);

    expect(((await res.json()) as { checks: Record<string, boolean> }).checks["DB:backup"]).toBe(false);
  });
});
