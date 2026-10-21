import { beforeAll, describe, expect, it } from "bun:test";

import { createApp } from "@y-core/forge/app";
import { contextVar, getAppContext, type Middleware } from "@y-core/forge/context";
import { requestLog } from "@y-core/forge/logging";
import { fakeKV, mapHandler } from "@y-core/forge/testing";

import { configStore, securityHeaders } from "../../src/app/config";
import { type MiddlewareContribution, registerMiddleware } from "../../src/app/middleware";
import type { AppEnv } from "../../src/app/types";
import { CONFIG_ENV } from "../env";

const ENV = { SITE_ORIGIN: "https://example.com", ...CONFIG_ENV } as unknown as AppEnv;

const TRAIL = contextVar<string[]>("middlewareTrail");

function mark(name: string): Middleware {
  return (context, next) => {
    const c = getAppContext(context);
    TRAIL.set(c, [...(TRAIL.getOptional(c) ?? []), name]);
    return next();
  };
}

/** An app carrying only the global chain these contributions build, and one route answering the trail the chain left. */
function appWith(contributions: readonly MiddlewareContribution[]) {
  const app = createApp<AppEnv>({ config: configStore });
  registerMiddleware(app, securityHeaders, contributions);
  mapHandler(app, "GET", "/probe", (context) => Response.json(TRAIL.getOptional(getAppContext(context)) ?? []));
  return app;
}

async function trailOf(contributions: readonly MiddlewareContribution[], env: AppEnv = ENV): Promise<unknown> {
  const res = await appWith(contributions).request("/probe", {}, env);
  expect(res.status).toBe(200);
  return res.json();
}

describe("registerMiddleware — the session", () => {
  it("runs the one contributed session ahead of every global", async () => {
    expect(await trailOf([{ globals: [mark("global")] }, { session: mark("session") }])).toEqual(["session", "global"]);
  });

  it("runs no session when no contribution supplies one", async () => {
    expect(await trailOf([{ globals: [mark("global")] }])).toEqual(["global"]);
  });

  it("refuses at startup when two contributions each supply a session", () => {
    expect(() => appWith([{ session: mark("first") }, { session: mark("second") }])).toThrow(
      "middleware: two contributions each supply a session, and the chain takes one.",
    );
  });
});

describe("registerMiddleware — contribution order", () => {
  it("runs the globals in the order their contributions arrive", async () => {
    expect(await trailOf([{ globals: [mark("a1"), mark("a2")] }, { globals: [mark("b")] }])).toEqual(["a1", "a2", "b"]);
  });

  it("follows the array rather than any order of its own when the contributions are swapped", async () => {
    expect(await trailOf([{ globals: [mark("b")] }, { globals: [mark("a1"), mark("a2")] }])).toEqual(["b", "a1", "a2"]);
  });

  it("runs every global before the path guards, and the guard groups in contribution order", async () => {
    const trail = await trailOf([
      { guards: [{ paths: ["/probe"], guards: [mark("guard-a")] }] },
      { globals: [mark("global")], guards: [{ paths: ["/probe"], guards: [mark("guard-b")] }] },
    ]);
    expect(trail).toEqual(["global", "guard-a", "guard-b"]);
  });

  it("leaves a guard group off a path it does not name", async () => {
    expect(await trailOf([{ guards: [{ paths: ["/elsewhere"], guards: [mark("guard")] }] }])).toEqual([]);
  });
});

describe("registerMiddleware — contributed bindings", () => {
  const REQUIRED: MiddlewareContribution = { bindings: [{ name: "PROBE_KV", methods: ["get"], label: "a probe binding" }] };

  it("serves a request carrying the binding a contribution requires", async () => {
    expect(await trailOf([REQUIRED], { ...ENV, PROBE_KV: { get: () => null } } as unknown as AppEnv)).toEqual([]);
  });

  it("refuses to serve when the binding a contribution requires is absent", async () => {
    const res = await appWith([REQUIRED]).request("/probe", {}, ENV);
    expect(res.status).toBe(500);
  });

  it("refuses to serve when the binding a contribution requires has the wrong shape", async () => {
    const res = await appWith([REQUIRED]).request("/probe", {}, { ...ENV, PROBE_KV: {} } as unknown as AppEnv);
    expect(res.status).toBe(500);
  });
});

describe("registerMiddleware — log redaction", () => {
  const MASK = "[redacted]";

  const SENSITIVE = {
    name: "Ada Lovelace",
    phone: "+44 20 7946 0000",
    message: "Please call me back",
    code: "482913",
    sentTo: "ada@example.org",
    recipient: "ada@example.org",
    ipAddress: "203.0.113.7",
    trueClientIp: "203.0.113.7",
    "cf-connecting-ip": "203.0.113.7",
    "x-forwarded-for": "203.0.113.7, 198.51.100.2",
    email: "ada@example.org",
    token: "tok_live_abc123",
  } as const;

  const SUBMISSION = { name: "Ada Lovelace", email: "ada@example.org", phone: "+44 20 7946 0000", message: "Please call me back" } as const;

  const PLAIN = { kind: "otp", status: 502, reason: "expired", error: { type: "TypeError", detail: "boom" } } as const;

  type StoredRecord = { message: string; data: Record<string, unknown> };

  let records: StoredRecord[] = [];

  beforeAll(async () => {
    const app = createApp<AppEnv>({ config: configStore });
    registerMiddleware(app, securityHeaders, []);
    mapHandler(app, "GET", "/probe-log", (context) => {
      requestLog.get(getAppContext(context)).info("redaction.probe", { ...SENSITIVE, submission: SUBMISSION, ...PLAIN });
      return new Response(null, { status: 204 });
    });
    const kv = fakeKV();
    const res = await app.request("/probe-log", {}, { ...ENV, LOGS_KV: kv } as unknown as AppEnv);
    expect(res.status).toBe(204);
    const { keys } = await kv.list();
    records = await Promise.all(keys.map(async (key) => JSON.parse((await kv.get(key.name, { type: "text" })) ?? "null") as StoredRecord));
  });

  function recordNamed(message: string): StoredRecord {
    const matching = records.filter((record) => record.message === message);
    expect(matching).toHaveLength(1);
    return matching[0] as StoredRecord;
  }

  for (const field of Object.keys(SENSITIVE)) {
    it(`masks a top-level "${field}" before the KV sink stores it`, () => {
      expect(recordNamed("redaction.probe").data[field]).toBe(MASK);
    });
  }

  it("masks every PII field of a nested submission", () => {
    expect(recordNamed("redaction.probe").data.submission).toEqual({ name: MASK, email: MASK, phone: MASK, message: MASK });
  });

  for (const [field, value] of Object.entries(PLAIN)) {
    it(`passes a non-PII "${field}" through unchanged`, () => {
      expect(recordNamed("redaction.probe").data[field]).toEqual(value);
    });
  }

  it("keeps the request summary's method and path readable", () => {
    const { data } = recordNamed("request.completed");
    expect(data.method).toBe("GET");
    expect(data.path).toBe("/probe-log");
  });
});
