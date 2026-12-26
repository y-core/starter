import { describe, expect, it, spyOn } from "bun:test";

import type { AuthBackChannelBinding } from "@y-core/forge/auth/relying";
import { buildRequest, captureLogs, createFakeExecutionContext } from "@y-core/forge/testing";
import { openBunD1 } from "@y-core/forge/testing/d1/bun";

import type { AppEnv } from "../../../src/app/types";
import workerModule, { createScheduled } from "../../../src/worker";
import { CONFIG_ENV, createTestEnv } from "../../env";
import { quietChannels } from "../app";
import { SITE_ORIGIN, createMinimumEnv } from "../bindings";
import { createAuthHost } from "./host";

const CLIENT = { clientId: CONFIG_ENV.AUTH_CLIENT_ID, clientSecret: CONFIG_ENV.AUTH_CLIENT_SECRET };
// `bun test` shares modules between files, so the query loads a copy that has built no app.
const UNBUILT_WORKER = "../../../src/worker?unbuilt";
const DELETED_USER = "01920000-0000-7000-8000-0000000000ff";
const CURSOR_AT_41 = "INSERT INTO auth_deletion_cursor (id, last_seq, last_deleted_at, updated_at) VALUES (1, 41, 1, 0)";

async function scheduledRun(issuer = createAuthHost(), seed?: string, channels = quietChannels) {
  const db = await openBunD1();
  if (seed !== undefined) await db.binding.exec(seed);
  const afters: number[] = [];
  const binding: AuthBackChannelBinding = { ...issuer.binding, deletions: (input) => (afters.push(input.after), issuer.binding.deletions(input)) };
  const env = createTestEnv({ ...createMinimumEnv(), AUTH: binding, DB: db.binding });
  const run = createScheduled(channels)({} as ScheduledController, env, createFakeExecutionContext());
  return { run, afters, issuer, db: db.binding, dispose: () => db.dispose() };
}

describe("the auth slice's scheduled entry point", () => {
  it("sits on the worker module beside fetch", () => {
    expect(workerModule.scheduled).toBeInstanceOf(Function);
  });

  it("pulls the deletion feed under this client's credentials from a fresh cursor, and resolves on a caught-up feed", async () => {
    const { run, afters, issuer, dispose } = await scheduledRun();

    await expect(run).resolves.toBeUndefined();
    expect(issuer.calls.map((call) => [call.method, call.input.clientId, call.input.clientSecret])).toEqual([
      ["deletions", CLIENT.clientId, CLIENT.clientSecret],
    ]);
    expect(afters).toEqual([0]);
    await dispose();
  });

  it("moves a cursor the pruned feed has outrun to just below its oldest tombstone and pulls again, holding no user rows to reconcile", async () => {
    const issuer = createAuthHost({ tombstones: [{ seq: 50, userId: DELETED_USER, deletedAt: 1 }] });
    const { run, afters, dispose } = await scheduledRun(issuer);

    await expect(run).resolves.toBeUndefined();
    expect(afters).toEqual([0, 49]);
    await dispose();
  });

  it("reads where to resume from this database's own cursor row", async () => {
    const issuer = createAuthHost({ tombstones: [{ seq: 41, userId: DELETED_USER, deletedAt: 1 }] });
    const { run, afters, dispose } = await scheduledRun(issuer, CURSOR_AT_41);

    await run;
    expect(afters).toEqual([41]);
    await dispose();
  });

  it("moves a cursor past the end of a reset feed back below its oldest tombstone, and resumes the pull from there", async () => {
    const issuer = createAuthHost({ tombstones: [{ seq: 5, userId: DELETED_USER, deletedAt: 2 }] });
    const { run, afters, db, dispose } = await scheduledRun(issuer, CURSOR_AT_41);

    await expect(run).resolves.toBeUndefined();
    expect(afters).toEqual([41, 4]);
    expect(await db.prepare("SELECT last_seq, last_deleted_at FROM auth_deletion_cursor").all()).toMatchObject({
      results: [{ last_seq: 5, last_deleted_at: 2 }],
    });
    await dispose();
  });

  it("rejects, so the cron reads as failed, when the auth host's feed is down", async () => {
    const issuer = createAuthHost();
    issuer.state.faults.deletions = "unavailable";
    const { run, dispose } = await scheduledRun(issuer);

    await expect(run).rejects.toThrow("auth deletion pull failed at feed");
    await dispose();
  });

  it("logs the failed pull to the channels the entry point was given", async () => {
    const issuer = createAuthHost();
    issuer.state.faults.deletions = "unavailable";
    const capture = captureLogs();
    const { run, dispose } = await scheduledRun(issuer, undefined, () => [capture.channel]);
    await run.catch(() => undefined);
    await dispose();

    expect(capture.records).toContainEqual(expect.objectContaining({ level: "error", data: expect.objectContaining({ failedAt: "feed" }) }));
  });

  it("rejects without asking the auth host when the database holds no cursor table", async () => {
    const { run, issuer, dispose } = await scheduledRun(undefined, "DROP TABLE auth_deletion_cursor");

    await expect(run).rejects.toThrow("auth deletion pull failed at cursor");
    expect(issuer.calls).toEqual([]);
    await dispose();
  });
});

describe("the worker module's fetch when the auth kit cannot read its env", () => {
  it("answers the hardened 500 with one error record holding the cause, then serves once the env is good", async () => {
    const written: Record<string, unknown>[] = [];
    const log = spyOn(console, "log").mockImplementation((line: string) => void written.push(JSON.parse(line) as Record<string, unknown>));
    const request = buildRequest("/", { baseUrl: SITE_ORIGIN }) as Request<unknown, IncomingRequestCfProperties>;
    const { default: unbuilt } = (await import(UNBUILT_WORKER)) as { default: typeof workerModule };
    const home = (env: AppEnv) => unbuilt.fetch?.(request, env, createFakeExecutionContext());

    try {
      const failed = await home(createTestEnv({ ...createMinimumEnv(), AUTH_ISSUER: undefined }));

      expect(failed?.status).toBe(500);
      expect(failed?.headers.get("content-security-policy")).toBe("default-src 'none'");
      expect(failed?.headers.get("x-content-type-options")).toBe("nosniff");
      expect(failed?.headers.get("referrer-policy")).toBe("no-referrer");
      expect(written.map(({ level, prefix, message, thrown }) => ({ level, prefix, message, thrown }))).toEqual([
        {
          level: "error",
          prefix: "app",
          message: "Unhandled error",
          thrown: expect.objectContaining({ detail: "Invalid environment: auth.issuer: missing" }),
        },
      ]);

      const served = await home(createMinimumEnv());
      expect(served?.status).toBe(200);
    } finally {
      log.mockRestore();
    }
  });
});
