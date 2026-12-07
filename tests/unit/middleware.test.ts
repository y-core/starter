import { beforeAll, describe, expect, it } from "bun:test";

import { createApp } from "@y-core/forge/app";
import type { MiddlewareContribution, MiddlewareGuardGroup } from "@y-core/forge/app";
import { createContextVar, getAppContext } from "@y-core/forge/context";
import type { Middleware, RefuseHook } from "@y-core/forge/context";
import { CSRF_FIELD_DEFAULT, FORM_MAX_BYTES_DEFAULT } from "@y-core/forge/form";
import { createLogger, createKvLogChannel, requestLog } from "@y-core/forge/logging";
import { createAnonymousSession, sessionCtx } from "@y-core/forge/session";
import { createFakeKV, mapHandler, issueTestCsrfToken, createQuietChannel } from "@y-core/forge/testing";

import { configStore, originPolicy, resolveCsrfRing, securityHeaders } from "../../src/app/config";
import { RATELIMITS } from "../../src/app/env.schema";
import { registerMiddleware } from "../../src/app/middleware";
import type { AppCsrfScope, AppEnv, AppLogChannels } from "../../src/app/types";
import { createRateLimitMiddleware, rateLimitPolicy } from "../../src/rate-limit/mod";
import { APP_KEY, CONFIG_ENV } from "../env";

const SITE_ORIGIN = "https://example.com";

const ENV = { SITE_ORIGIN, ...CONFIG_ENV } as unknown as AppEnv;

const CALLER_IP = "203.0.113.1";

const SAME_ORIGIN: Record<string, string> = { Origin: SITE_ORIGIN, "Sec-Fetch-Site": "same-origin", "CF-Connecting-IP": CALLER_IP };

const FORM = "application/x-www-form-urlencoded";

const POST_PATH = "/probe-post";

/** The logger a bare app's error handler writes to, which no case here reads. */
const QUIET_APP_LOGGER = createLogger("app", { channels: [createQuietChannel()] });

const KV_ONLY: AppLogChannels = (env) => (env.LOGS_KV ? [createKvLogChannel(env.LOGS_KV)] : []);

const TRAIL = createContextVar<string[]>("middlewareTrail");

function mark(name: string): Middleware {
  return (context, next) => {
    const c = getAppContext(context);
    TRAIL.set(c, [...(TRAIL.getOptional(c) ?? []), name]);
    return next();
  };
}

const cookieSession = () => createAnonymousSession<AppEnv>({ storage: "cookie", ring: resolveCsrfRing });

/** An app carrying only the chain `registerMiddleware` builds from these contributions and scopes, with probes answering the trail, the session and every POST it reaches. */
function appWith(contributions: readonly MiddlewareContribution<AppEnv>[], scopes: readonly AppCsrfScope[] = []) {
  const app = createApp<AppEnv>({ config: configStore, logger: QUIET_APP_LOGGER });
  registerMiddleware(app, securityHeaders, KV_ONLY, contributions, scopes);
  mapHandler(app, "GET", "/probe", (context) => Response.json(TRAIL.getOptional(getAppContext(context)) ?? []));
  mapHandler(app, "GET", "/session", (context) => new Response(sessionCtx.get(getAppContext(context)).id));
  for (const path of [POST_PATH, "/unbound-a", "/unbound-b", "/excluded-a", "/excluded-b"]) {
    mapHandler(app, "POST", path, (context) => Response.json(TRAIL.getOptional(getAppContext(context)) ?? []));
  }
  return app;
}

type ProbeApp = ReturnType<typeof appWith>;

async function trailOf(contributions: readonly MiddlewareContribution<AppEnv>[], env: AppEnv = ENV): Promise<unknown> {
  const res = await appWith(contributions).request("/probe", {}, env);
  expect(res.status).toBe(200);
  return res.json();
}

/** The session cookie `app` issues a first visit, and the id a token is bound to under it. */
async function sessionOf(app: ProbeApp): Promise<{ cookie: string; id: string }> {
  const res = await app.request("/session", {}, ENV);
  const cookie = res.headers.getSetCookie()[0]?.split(";")[0];
  if (cookie === undefined) throw new Error("the session contribution issued no cookie");
  return { cookie, id: await res.text() };
}

function postTo(app: ProbeApp, path: string, headers: Record<string, string>, env: AppEnv = ENV, body = "a=1"): Promise<Response> {
  return app.request(path, { method: "POST", headers: { "content-type": FORM, ...SAME_ORIGIN, ...headers }, body }, env);
}

async function answerOf(res: Response): Promise<{ status: number; body: string }> {
  return { status: res.status, body: await res.text() };
}

/** Marks the trail with whether a session was on the request by the time it ran. */
const sessionSeen: Middleware = (context, next) => mark(sessionCtx.getOptional(context) === undefined ? "no session" : "session")(context, next);

describe("registerMiddleware — the session", () => {
  it("runs the one contributed session ahead of every global", async () => {
    expect(await trailOf([{ globals: [sessionSeen] }, { session: cookieSession() }])).toEqual(["session"]);
  });

  it("runs no session when no contribution supplies one", async () => {
    expect(await trailOf([{ globals: [sessionSeen] }])).toEqual(["no session"]);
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

describe("registerMiddleware — the CSRF policy's subject under a contributed session", () => {
  const app = appWith([{ session: cookieSession() }]);

  it("admits a token bound to the request's own session", async () => {
    const { cookie, id } = await sessionOf(app);
    const token = await issueTestCsrfToken(APP_KEY, POST_PATH, { subject: id });

    expect(await answerOf(await postTo(app, POST_PATH, { cookie, "X-CSRF-Token": token }))).toEqual({ status: 200, body: "[]" });
  });

  it("refuses a token bound to no session with 403", async () => {
    const { cookie } = await sessionOf(app);
    const token = await issueTestCsrfToken(APP_KEY, POST_PATH);

    expect(await answerOf(await postTo(app, POST_PATH, { cookie, "X-CSRF-Token": token }))).toEqual({ status: 403, body: "Forbidden" });
  });

  it("refuses a token bound to another session with 403", async () => {
    const { cookie } = await sessionOf(app);
    const other = await sessionOf(app);
    const token = await issueTestCsrfToken(APP_KEY, POST_PATH, { subject: other.id });

    expect(await answerOf(await postTo(app, POST_PATH, { cookie, "X-CSRF-Token": token }))).toEqual({ status: 403, body: "Forbidden" });
  });
});

describe("registerMiddleware — the CSRF policy's subject with no session contributed", () => {
  it("admits a token bound to no session, since there is none to bind it to", async () => {
    const app = appWith([]);
    const token = await issueTestCsrfToken(APP_KEY, POST_PATH);

    expect(await answerOf(await postTo(app, POST_PATH, { "X-CSRF-Token": token }))).toEqual({ status: 200, body: "[]" });
  });

  it("still refuses a token-less POST with 403", async () => {
    expect(await answerOf(await postTo(appWith([]), POST_PATH, {}))).toEqual({ status: 403, body: "Forbidden" });
  });
});

describe("registerMiddleware — the slices' CSRF scopes", () => {
  const SCOPES: AppCsrfScope[] = [
    { unboundPaths: ["/unbound-a"], exclude: ["/excluded-a"] },
    { unboundPaths: ["/unbound-b"], exclude: ["/excluded-b"] },
  ];
  const app = appWith([{ session: cookieSession() }], SCOPES);

  for (const path of ["/unbound-a", "/unbound-b"]) {
    it(`admits a token bound to no session at ${path}, which one scope names unbound, under a session`, async () => {
      const { cookie } = await sessionOf(app);
      const token = await issueTestCsrfToken(APP_KEY, path);

      expect(await answerOf(await postTo(app, path, { cookie, "X-CSRF-Token": token }))).toEqual({ status: 200, body: "[]" });
    });

    it(`still refuses a token-less POST to ${path} with 403, since unbound is not unchecked`, async () => {
      const { cookie } = await sessionOf(app);

      expect(await answerOf(await postTo(app, path, { cookie }))).toEqual({ status: 403, body: "Forbidden" });
    });
  }

  for (const path of ["/excluded-a", "/excluded-b"]) {
    it(`admits a token-less POST to ${path}, which one scope excludes`, async () => {
      expect(await answerOf(await postTo(app, path, {}))).toEqual({ status: 200, body: "[]" });
    });
  }

  it("refuses a token bound to no session at a path no scope names with 403", async () => {
    const { cookie } = await sessionOf(app);
    const token = await issueTestCsrfToken(APP_KEY, POST_PATH);

    expect(await answerOf(await postTo(app, POST_PATH, { cookie, "X-CSRF-Token": token }))).toEqual({ status: 403, body: "Forbidden" });
  });
});

describe("registerMiddleware — a mutation no route answers", () => {
  const app = appWith([]);

  it("refuses a token-less POST to an unmapped path with 403 before the router can answer 404", async () => {
    expect(await answerOf(await postTo(app, "/nowhere", {}))).toEqual({ status: 403, body: "Forbidden" });
  });

  it("refuses a token-less POST to an unmapped /api path with 403", async () => {
    expect(await answerOf(await postTo(app, "/api/nowhere", {}))).toEqual({ status: 403, body: "Forbidden" });
  });

  it("answers a GET of the same unmapped path with 404, so the 403 above is the policy's", async () => {
    expect((await app.request("/nowhere", {}, ENV)).status).toBe(404);
  });
});

describe("registerMiddleware — CORS on /api", () => {
  const app = appWith([]);
  mapHandler(app, "GET", "/api/probe", () => new Response("ok"));

  const allowOriginFor = async (origin: string) =>
    (await app.request("/api/probe", { headers: { Origin: origin } }, ENV)).headers.get("Access-Control-Allow-Origin");

  it("allows the origin this request's config derives", async () => {
    expect(await allowOriginFor(SITE_ORIGIN)).toBe(SITE_ORIGIN);
  });

  it("allows no origin outside that allowlist", async () => {
    expect(await allowOriginFor("https://evil.example")).toBeNull();
  });
});

/** A hook answering the refusal it was handed as JSON, so a case reads which guard refused and why. */
const echoRefusal: RefuseHook<AppEnv> = (_c, refusal) => Response.json(refusal, { status: refusal.status });

/** A limiter recording every key it is asked about, answering each with `success`. */
function recordingLimiter(success: boolean) {
  const keys: string[] = [];
  return {
    keys,
    env: {
      ...ENV,
      RATE_LIMITER: {
        limit: async ({ key }: { key: string }) => {
          keys.push(key);
          return { success };
        },
      },
    } as unknown as AppEnv,
  };
}

const LIMITED_GROUP: MiddlewareGuardGroup<AppEnv> = { paths: [POST_PATH], origin: originPolicy, rateLimit: rateLimitPolicy, onRefuse: echoRefusal };

describe("registerMiddleware — the order of origin, rate limit and CSRF across two groups on one path", () => {
  // Only the second group carries a hook; as the last group on the path, it answers the CSRF verify as well as its own origin check and limit.
  const app = appWith([createRateLimitMiddleware(), { guards: [{ paths: [POST_PATH], guards: [mark("guard")] }] }, { guards: [LIMITED_GROUP] }]);

  it("refuses a foreign token-less POST at the origin check, before the limiter is asked", async () => {
    const limiter = recordingLimiter(false);
    const res = await postTo(app, POST_PATH, { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" }, limiter.env);

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ guard: "origin", status: 403, reason: "cross-site" });
    expect(limiter.keys).toEqual([]);
  });

  it("refuses a same-origin token-less POST the limiter has no budget for with 429, before the CSRF check", async () => {
    const limiter = recordingLimiter(false);
    const res = await postTo(app, POST_PATH, {}, limiter.env);

    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ guard: "rate-limit", status: 429, retryAfter: RATELIMITS.RATE_LIMITER.period });
    expect(limiter.keys).toEqual([CALLER_IP]);
  });

  it("refuses a same-origin token-less POST the limiter admits with the CSRF check's 403, answered by the echoing group's hook", async () => {
    const limiter = recordingLimiter(true);
    const res = await postTo(app, POST_PATH, {}, limiter.env);

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ guard: "csrf", status: 403, reason: "missing-token" });
    expect(limiter.keys).toEqual([CALLER_IP]);
  });

  it("admits a same-origin POST with a valid token through every group to the handler", async () => {
    const limiter = recordingLimiter(true);
    const token = await issueTestCsrfToken(APP_KEY, POST_PATH);
    const res = await postTo(app, POST_PATH, { "X-CSRF-Token": token }, limiter.env);

    expect(await answerOf(res)).toEqual({ status: 200, body: '["guard"]' });
  });
});

describe("registerMiddleware — what a group's refusal hook is handed", () => {
  const app = appWith([createRateLimitMiddleware(), { guards: [LIMITED_GROUP] }]);

  it("sets Retry-After on a 429 to the period the generated rate-limit table gives the binding", async () => {
    const res = await postTo(app, POST_PATH, {}, recordingLimiter(false).env);

    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe(String(RATELIMITS.RATE_LIMITER.period));
  });

  it("sets no Retry-After on a refusal that is not a 429", async () => {
    const res = await postTo(app, POST_PATH, { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" }, recordingLimiter(true).env);

    expect(res.status).toBe(403);
    expect(res.headers.get("retry-after")).toBeNull();
  });

  it("answers 503 for the binding's absence, never asking a limiter", async () => {
    const res = await postTo(app, POST_PATH, {}, ENV);

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ guard: "rate-limit", status: 503, reason: "binding-absent" });
  });

  it("refuses a body-borne token in a form over the cap with 413, reason too-large", async () => {
    const padding = "a".repeat(FORM_MAX_BYTES_DEFAULT);
    const body = new URLSearchParams({ [CSRF_FIELD_DEFAULT]: await issueTestCsrfToken(APP_KEY, POST_PATH), padding }).toString();
    const res = await postTo(app, POST_PATH, {}, recordingLimiter(true).env, body);

    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ guard: "csrf", status: 413, reason: "too-large" });
  });

  it("refuses a body the policy cannot parse for a token with 400, reason unreadable-body", async () => {
    // A multipart body whose boundary never appears, so no part can be read out of it.
    const res = await postTo(
      app,
      POST_PATH,
      { "content-type": "multipart/form-data; boundary=declared" },
      recordingLimiter(true).env,
      "--other\r\n",
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ guard: "csrf", status: 400, reason: "unreadable-body" });
  });
});

type StoredRecord = { level: string; message: string; data: Record<string, unknown> };

/** Every record the KV sink stored for one request through `app`. */
async function recordsOf(app: ProbeApp, env: AppEnv, headers: Record<string, string>): Promise<StoredRecord[]> {
  const kv = createFakeKV();
  await postTo(app, POST_PATH, headers, { ...env, LOGS_KV: kv } as unknown as AppEnv);
  const { keys } = await kv.list();
  return Promise.all(keys.map(async (key) => JSON.parse((await kv.get(key.name, { type: "text" })) ?? "null") as StoredRecord));
}

/** The level, message and refusal fields of every `security.*` record among `records`. */
function refusalLines(records: StoredRecord[]) {
  return records
    .filter((record) => record.message.startsWith("security."))
    .map(({ level, message, data }) => ({ level, message, guard: data.refusedBy, status: data.status, reason: data.refusal }));
}

describe("registerMiddleware — the refusal log", () => {
  it("logs an origin refusal as security.origin.refused at warn", async () => {
    const app = appWith([createRateLimitMiddleware(), { guards: [LIMITED_GROUP] }]);
    const records = await recordsOf(app, recordingLimiter(true).env, { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" });

    expect(refusalLines(records)).toEqual([
      { level: "warn", message: "security.origin.refused", guard: "origin", status: 403, reason: "cross-site" },
    ]);
  });

  it("logs a spent budget as security.rate-limit.refused at warn", async () => {
    const app = appWith([createRateLimitMiddleware(), { guards: [LIMITED_GROUP] }]);
    const records = await recordsOf(app, recordingLimiter(false).env, {});

    expect(refusalLines(records)).toEqual([
      { level: "warn", message: "security.rate-limit.refused", guard: "rate-limit", status: 429, reason: null },
    ]);
  });

  it("logs an absent limiter binding as security.rate-limit.refused at error", async () => {
    const app = appWith([createRateLimitMiddleware(), { guards: [LIMITED_GROUP] }]);
    const records = await recordsOf(app, ENV, {});

    expect(refusalLines(records)).toEqual([
      { level: "error", message: "security.rate-limit.refused", guard: "rate-limit", status: 503, reason: "binding-absent" },
    ]);
  });

  it("logs a token-less mutation as security.csrf.refused at warn", async () => {
    const records = await recordsOf(appWith([]), ENV, {});

    expect(refusalLines(records)).toEqual([
      { level: "warn", message: "security.csrf.refused", guard: "csrf", status: 403, reason: "missing-token" },
    ]);
  });
});

describe("registerMiddleware — contributed bindings", () => {
  const REQUIRED: MiddlewareContribution<AppEnv> = { bindings: [{ name: "PROBE_KV", methods: ["get"], label: "a probe binding" }] };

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

  let records: StoredRecord[] = [];

  beforeAll(async () => {
    const app = createApp<AppEnv>({ config: configStore, logger: QUIET_APP_LOGGER });
    registerMiddleware(app, securityHeaders, KV_ONLY, []);
    mapHandler(app, "GET", "/probe-log", (context) => {
      requestLog.get(getAppContext(context)).info("redaction.probe", { ...SENSITIVE, submission: SUBMISSION, ...PLAIN });
      return new Response(null, { status: 204 });
    });
    const kv = createFakeKV();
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
