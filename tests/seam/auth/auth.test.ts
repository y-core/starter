import { describe, expect, it } from "bun:test";

import { getAppContext } from "@y-core/forge/context";
import { createController, createMiddleware, get, route } from "@y-core/forge/router";
import { createD1Sessions } from "@y-core/forge/storage/db";
import type { D1PreparedStatement } from "@y-core/forge/storage/db";
import { captureLogs } from "@y-core/forge/testing";
import type { CapturedLogs } from "@y-core/forge/testing";
import { openBunD1 } from "@y-core/forge/testing/d1/bun";

import { securityHeaders } from "../../../src/app/config";
import type { AppEnv } from "../../../src/app/types";
import { resolveAuthRequestServices } from "../../../src/auth/app/auth";
import { createWorker } from "../../../src/worker";
import { createMinimumEnv } from "../bindings";

const USER_ID = "01890a5d-ac96-774b-bcce-b302099a8057";
const USER_EMAIL = "ada@example.com";

// Under `/api/` so the navbar identity guard, which builds this request's auth services before any
// route middleware runs, leaves them to be built here, inside the D1 session the route opens.
const lookupRouteMap = route({ lookups: get("/api/fixture/auth-lookups") });

/** The capture the request in flight logs to, replaced by each `lookups` call. */
let capture: CapturedLogs = captureLogs();

const lookupApp = createWorker(securityHeaders, () => [capture.channel]);
lookupApp.map(
  lookupRouteMap,
  createController(lookupRouteMap, {
    actions: {
      lookups: {
        middleware: createMiddleware(createD1Sessions<AppEnv>({ binding: (c) => c.env.DB })),
        handler: async (context) => {
          const c = getAppContext<AppEnv>(context);
          const { users } = await resolveAuthRequestServices(c);
          const emails: string[] = [];
          for (let run = 0; run < Number(c.url.searchParams.get("count")); run += 1) {
            const found = await users.findById(USER_ID);
            if (!found.ok) throw found.error;
            emails.push(found.data?.email ?? "");
          }
          return Response.json(emails.slice(0, 1));
        },
      },
    },
  }),
);

/** A database holding one account, whose D1 sessions report every statement prepared through them. */
async function lookupDatabase() {
  const db = await openBunD1();
  const hex = USER_ID.replaceAll("-", "");
  await db.binding.exec(
    `INSERT INTO auth_users (id, email, email_key, email_verified_at, is_admin, created_at, updated_at)
     VALUES (unhex('${hex}'), '${USER_EMAIL}', '${USER_EMAIL}', 1, 0, 1, 1)`,
  );
  const throughSession: string[] = [];
  const database = {
    ...db.binding,
    withSession: () => ({
      prepare: (query: string): D1PreparedStatement => {
        throughSession.push(query);
        return db.binding.prepare(query);
      },
      batch: db.binding.batch,
      getBookmark: () => null,
    }),
  };
  return { db: database, dispose: db.dispose, throughSession };
}

/** Drives `count` user lookups through one request, answering the response and every log record the request wrote. */
async function lookups(count: number) {
  const { db, dispose, throughSession } = await lookupDatabase();
  const env = { ...createMinimumEnv(), DB: db, RATE_LIMITER: { limit: async () => ({ success: true }) } } as unknown as AppEnv;
  capture = captureLogs();
  const res = await lookupApp.request(`${lookupRouteMap.lookups.href()}?count=${count}`, {}, env);
  await dispose();
  const budget = capture.records.filter((record) => record.message === "d1.request.budget");
  return { res, throughSession, budget: budget.map((record): Record<string, unknown> => ({ level: record.level, ...record.data })) };
}

describe("the auth stores' D1 client", () => {
  it("sends an auth store's lookup through the D1 session its request opened", async () => {
    const { res, throughSession } = await lookups(1);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([USER_EMAIL]);
    expect(throughSession).toHaveLength(1);
  });

  it("sends nothing through that session for a request that looks nothing up, so the count above is the lookup's", async () => {
    const { res, throughSession } = await lookups(0);

    expect(res.status).toBe(200);
    expect(throughSession).toEqual([]);
  });
});

// Forge's thresholds, confirmed in its `storage/db/budget.ts`: a warning at the eleventh run of one
// statement and at the 900th call of a request. Written as literals because forge exports neither.
describe("the per-request D1 query budget on the auth stores", () => {
  it("warns once when an auth request runs one statement an eleventh time", async () => {
    const { res, budget } = await lookups(11);

    expect(res.status).toBe(200);
    expect(budget).toHaveLength(1);
    expect(budget[0]).toMatchObject({ level: "warn", cause: "repeats", runs: 11, queries: 11 });
  });

  it("logs no budget record for an auth request that runs one statement ten times", async () => {
    const { res, budget } = await lookups(10);

    expect(res.status).toBe(200);
    expect(budget).toEqual([]);
  });

  it("warns once when an auth request reaches its 900th call", async () => {
    const { res, budget } = await lookups(900);

    expect(res.status).toBe(200);
    const queries = budget.filter((record) => record.cause === "queries");
    expect(queries).toHaveLength(1);
    expect(queries[0]).toMatchObject({ level: "warn", cause: "queries", queries: 900 });
  });

  it("logs no call-count record for an auth request that stops at 899 calls", async () => {
    const { res, budget } = await lookups(899);

    expect(res.status).toBe(200);
    expect(budget.filter((record) => record.cause === "queries")).toEqual([]);
  });
});
