import { describe, expect, it } from "bun:test";

import { requestLog } from "@y-core/forge/logging";
import { createTestContext } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { contextRecordsCtx, contextRequestLogger, contextStampCtx, stampContext } from "../../../src/showcase/app/middleware";

const contextAt = (url: string) => createTestContext<AppEnv>(new Request(url));

const ok = async () => new Response("ok");

describe("stampContext", () => {
  it("publishes its fixed value before the handler runs", async () => {
    const c = contextAt("https://example.com/showcase/platform/context");
    let seen: string | undefined;

    await stampContext(c, async () => {
      seen = contextStampCtx.getOptional(c);
      return ok();
    });

    expect(seen).toBe("Set by the route's stampContext middleware");
  });
});

describe("contextRequestLogger", () => {
  it("masks an email field before the in-memory channel stores the record", async () => {
    const c = contextAt("https://example.com/showcase/platform/context");

    await contextRequestLogger(c, async () => {
      requestLog.get(c).info("probe", { email: "ada@example.com" });
      return ok();
    });

    expect(contextRecordsCtx.get(c)[0]?.data).toEqual({ email: "[redacted]" });
  });

  it("gives each request its own channel, so one request's records never reach another's", async () => {
    const first = contextAt("https://example.com/showcase/platform/context/first");
    const second = contextAt("https://example.com/showcase/platform/context/second");

    await contextRequestLogger(first, async () => {
      requestLog.get(first).info("first");
      await contextRequestLogger(second, async () => {
        requestLog.get(second).info("second");
        return ok();
      });
      return ok();
    });

    expect(contextRecordsCtx.get(first).map((record) => record.message)).toEqual(["first", "request.completed"]);
    expect(contextRecordsCtx.get(second).map((record) => record.message)).toEqual(["second", "request.completed"]);
  });
});
