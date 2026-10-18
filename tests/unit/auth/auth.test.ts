import { describe, expect, it } from "bun:test";

import { createTestContext } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { resolveAuthRing, resolveSessionRing } from "../../../src/auth/app/auth";
import { CONFIG_ENV } from "../../env";

const SITE_ORIGIN = "https://example.com";

const ENV = { SITE_ORIGIN, ...CONFIG_ENV } as unknown as AppEnv;

function freshEnv(): AppEnv {
  return { ...ENV };
}

function context(env: AppEnv) {
  return createTestContext<AppEnv>(new Request(`${SITE_ORIGIN}/`), { env });
}

describe("resolveSessionRing", () => {
  it("hands two requests under one env the same ring", async () => {
    const env = freshEnv();
    expect(await resolveSessionRing(context(env))).toBe(await resolveSessionRing(context(env)));
  });

  it("builds a new ring for a fresh env holding the same secrets", async () => {
    expect(await resolveSessionRing(context(freshEnv()))).not.toBe(await resolveSessionRing(context(freshEnv())));
  });
});

describe("resolveAuthRing", () => {
  it("hands two requests under one env the same ring", async () => {
    const env = freshEnv();
    expect(await resolveAuthRing(context(env))).toBe(await resolveAuthRing(context(env)));
  });

  it("builds a new ring for a fresh env holding the same secrets", async () => {
    expect(await resolveAuthRing(context(freshEnv()))).not.toBe(await resolveAuthRing(context(freshEnv())));
  });
});

describe("key ring resolution under one env", () => {
  it("hands concurrent cold requests the same session ring", async () => {
    const env = freshEnv();
    const [first, second] = await Promise.all([resolveSessionRing(context(env)), resolveSessionRing(context(env))]);
    expect(first).toBe(second);
  });

  it("keeps the session ring and the auth ring apart", async () => {
    const env = freshEnv();
    expect(await resolveSessionRing(context(env))).not.toBe(await resolveAuthRing(context(env)));
  });
});
