import { describe, expect, it } from "bun:test";

import { fakeD1 } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { app } from "../../../src/worker";
import { CONFIG_ENV } from "../../env";
import { createTestBindings } from "../bindings";

function healthEnv(db: unknown): AppEnv {
  return { SITE_ORIGIN: "https://example.com", ...CONFIG_ENV, ...createTestBindings(), DB: db } as unknown as AppEnv;
}

describe("GET /api/health — the DB and DB:schema checks", () => {
  it("answers 200 with DB, DB:schema and csrf all passing when no recorded fingerprint disagrees with the schema", async () => {
    const res = await app.request("/api/health", {}, healthEnv(fakeD1()));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, checks: { DB: true, "DB:schema": true, csrf: true } });
  });

  it("answers 503 with DB:schema failing and DB still passing when the recorded fingerprint has drifted", async () => {
    const drifted = fakeD1((sql) => (sql.includes("_forge_migrations") ? [{ fingerprint: "not-the-fingerprint-of-this-schema" }] : []));
    const res = await app.request("/api/health", {}, healthEnv(drifted));

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, checks: { DB: true, "DB:schema": false, csrf: true } });
  });
});

describe("GET /api/health — without a usable DB binding", () => {
  it("is refused with a 500 before the health route runs when the DB binding is absent", async () => {
    const { DB: _absent, ...env } = healthEnv(fakeD1()) as unknown as Record<string, unknown>;

    const res = await app.request("/api/health", {}, env as unknown as AppEnv);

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
