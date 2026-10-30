import { afterEach, describe, expect, it } from "bun:test";

import { createDevWiring, devWiring } from "../../../src/app/relax.dev";
import { devWiring as strictDevWiring } from "../../../src/app/relax.strict";
import { mountLogViewer } from "../../../src/controllers/logs.dev";

const flags = globalThis as { __FORGE_DEV__?: unknown };

afterEach(() => {
  delete flags.__FORGE_DEV__;
});

describe("the wiring a `forge cf dev` build arms", () => {
  it("answers with the relaxed wiring once the build defines the flag true", () => {
    flags.__FORGE_DEV__ = true;

    expect(devWiring().mount).toBe(mountLogViewer);
  });

  it("admits Wrangler's live-reload script and nothing else to the CSP", () => {
    const { csp } = createDevWiring();

    expect(Object.keys(csp)).toEqual(["scriptSrc"]);
    expect(csp.scriptSrc).toHaveLength(1);
    expect(csp.scriptSrc?.[0]).toMatch(/^'sha256-[A-Za-z0-9+/]{43}='$/);
  });

  it("mounts the log viewer", () => {
    expect(createDevWiring().mount).toBe(mountLogViewer);
  });
  // feature:auth:begin

  it("hands the auth group a notifier that writes the address and the code", async () => {
    const notifier = createDevWiring().notifier;
    const logged: unknown[][] = [];
    const savedLog = console.log;
    console.log = (...args: unknown[]) => logged.push(args);
    try {
      await notifier?.send({ kind: "otp", to: "ada@example.com", code: "482913", expiresAt: 0 }, new AbortController().signal);
    } finally {
      console.log = savedLog;
    }

    expect(logged).toEqual([["auth.notify", { kind: "otp", expiresAt: 0, to: "ada@example.com", code: "482913", url: undefined }]]);
  });
  // feature:auth:end
});

describe("the wiring every other build resolves to", () => {
  it("adds nothing when the build defines no flag", () => {
    expect(devWiring()).toEqual({ csp: {} });
  });

  it("adds nothing when the flag is defined false", () => {
    flags.__FORGE_DEV__ = false;

    expect(devWiring()).toEqual({ csp: {} });
  });

  it("adds nothing when the flag is truthy but not true", () => {
    flags.__FORGE_DEV__ = "true";

    expect(devWiring()).toEqual({ csp: {} });
  });

  it("is the strict wiring, which widens no CSP and mounts and notifies nothing", () => {
    expect(strictDevWiring()).toEqual({ csp: {} });
  });
});
