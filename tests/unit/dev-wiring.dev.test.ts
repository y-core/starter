import { afterEach, describe, expect, it } from "bun:test";

import type { DevWiring } from "../../src/app/types";
import { mountLogViewer } from "../../src/controllers/logs.dev";
import { devWiring as strictDevWiring } from "../../src/dev-wiring.strict";

const flags = globalThis as { __FORGE_DEV__?: unknown };

let instance = 0;

/** `src/dev-wiring.dev.ts` evaluated afresh under `flag`, which a build defines before the module runs. */
async function wiringUnder(flag: unknown): Promise<DevWiring> {
  flags.__FORGE_DEV__ = flag;
  instance += 1;
  const specifier = `../../src/dev-wiring.dev.ts?instance=${instance}`;
  return ((await import(specifier)) as { devWiring: DevWiring }).devWiring;
}

afterEach(() => {
  delete flags.__FORGE_DEV__;
});

describe("the wiring a `forge cf dev` build arms", () => {
  it("admits Wrangler's live-reload script and nothing else to the CSP", async () => {
    const { csp } = await wiringUnder(true);

    expect(Object.keys(csp)).toEqual(["scriptSrc"]);
    expect(csp.scriptSrc).toHaveLength(1);
    expect(csp.scriptSrc?.[0]).toMatch(/^'sha256-[A-Za-z0-9+/]{43}='$/);
  });

  it("mounts the log viewer", async () => {
    expect((await wiringUnder(true)).mount).toBe(mountLogViewer);
  });
  // feature:auth:begin

  it("hands the auth group a notifier that writes the address and the code", async () => {
    const notifier = (await wiringUnder(true)).notifier;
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
  it("adds nothing when the build defines no flag", async () => {
    expect(await wiringUnder(undefined)).toBe(strictDevWiring);
  });

  it("adds nothing when the flag is defined false", async () => {
    expect(await wiringUnder(false)).toBe(strictDevWiring);
  });

  it("adds nothing when the flag is truthy but not true", async () => {
    expect(await wiringUnder("true")).toBe(strictDevWiring);
  });

  it("is the strict wiring, which widens no CSP and mounts and notifies nothing", () => {
    expect(strictDevWiring).toEqual({ csp: {} });
  });
});
