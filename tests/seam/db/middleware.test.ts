import { describe, expect, it } from "bun:test";

import type { AppEnv } from "../../../src/app/types";
import { app } from "../app";
import { createMinimumEnv } from "../bindings";

const minimumEnv = createMinimumEnv();

describe("the database's part of the global chain", () => {
  it("serves a request when the DB binding is present", async () => {
    const res = await app.request("/", {}, minimumEnv);

    expect(res.status).toBe(200);
  });

  it("refuses to serve rather than degrading when the DB binding is absent", async () => {
    const { DB: _absent, ...env } = minimumEnv as unknown as Record<string, unknown>;

    const res = await app.request("/", {}, env as unknown as AppEnv);

    expect(res.status).toBe(500);
  });
});
