import { afterEach, describe, expect, it } from "bun:test";
import { beforeEach } from "bun:test"; /* feature:email */

import { createApp } from "@y-core/forge/app";
import type { MailMessage } from "@y-core/forge/services/mail"; /* feature:email */
import { createFakeKV } from "@y-core/forge/testing";
import { captureLogs } from "@y-core/forge/testing"; /* feature:email */

import { configStore } from "../../src/app/config";
import { createDevWiring, devWiring } from "../../src/app/relax.dev";
// warden-allow code-rules-import-alias — separates the strict wiring from the development one of the same name
import { devWiring as strictDevWiring } from "../../src/app/relax.strict";
import { fixtures } from "../../src/app/secrets.fixtures"; /* feature:email */
import type { AppEnv } from "../../src/app/types";
import { logsNav } from "../../src/controllers/logs.dev";
import { devMailer } from "../../src/email/services/mail.dev"; /* feature:email */
import { CONFIG_ENV, createTestEnv } from "../env";

const flags = globalThis as { __FORGE_DEV__?: unknown };

afterEach(() => {
  delete flags.__FORGE_DEV__;
});

function armedEnv(overrides: Record<string, unknown> = {}): AppEnv {
  return createTestEnv({ ...CONFIG_ENV, SITE_ORIGIN: "https://example.com", LOGS_KV: createFakeKV(), ...overrides });
}

function mounted() {
  const app = createApp<AppEnv>({ config: configStore });
  createDevWiring().mount?.(app);
  return app;
}

describe("the wiring a `forge cf dev` build arms", () => {
  it("answers with the relaxed wiring once the build defines the flag true", () => {
    flags.__FORGE_DEV__ = true;

    expect(devWiring().nav).toBe(logsNav);
  });

  it("admits Wrangler's live-reload script and nothing else to the CSP", () => {
    const { csp } = createDevWiring();

    expect(Object.keys(csp)).toEqual(["scriptSrc"]);
    expect(csp.scriptSrc).toHaveLength(1);
    // warden-allow apps-code-review-substring-markup — a CSP hash source, matched by its shape
    expect(csp.scriptSrc?.[0]).toMatch(/^'sha256-[A-Za-z0-9+/]{43}='$/);
  });

  it("mounts the log viewer and links it from the navbar", async () => {
    flags.__FORGE_DEV__ = true;

    const res = await mounted().request("/logs", {}, armedEnv());

    expect(res.status).toBe(200);
    expect(createDevWiring().nav).toBe(logsNav);
  });
});

// feature:email:begin
const MAILBOX = "/__dev/mail?to=alice%40example.test";
const BEARING_TOKEN = { authorization: `Bearer ${fixtures.DEV_MAILBOX_TOKEN}` };
const MESSAGE: MailMessage = { to: ["alice@example.test"], subject: "Enquiry from Alice", text: "Hello" };

async function mountedAfterMailing() {
  const app = mounted();
  const config = configStore.get(armedEnv());
  expect(await createDevWiring().mail?.(config, captureLogs().logger).send(MESSAGE)).toEqual({
    ok: true,
    data: { provider: "dev", messageId: null },
  });
  return app;
}

describe("the wiring a `forge cf dev` build arms — the dev mailbox", () => {
  beforeEach(() => {
    flags.__FORGE_DEV__ = true;
  });

  it("mails through the dev mailer", () => {
    expect(createDevWiring().mail).toBe(devMailer);
  });

  it("answers GET /__dev/mail?to= bearing DEV_MAILBOX_TOKEN with the message sent to that address, uncached", async () => {
    const app = await mountedAfterMailing();

    const res = await app.request(MAILBOX, { headers: BEARING_TOKEN }, armedEnv());

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const { messages } = (await res.json()) as { messages: { to: string[]; subject: string }[] };
    expect(messages[0]).toMatchObject({ to: ["alice@example.test"], subject: "Enquiry from Alice" });
  });

  it("answers 404 to a GET bearing a token other than DEV_MAILBOX_TOKEN", async () => {
    const app = await mountedAfterMailing();

    const res = await app.request(MAILBOX, { headers: { authorization: `Bearer ${"0".repeat(64)}` } }, armedEnv());

    expect(res.status).toBe(404);
  });

  it("answers 404 to a GET bearing the fixture token when DEV_MAILBOX_TOKEN is unset", async () => {
    const app = await mountedAfterMailing();

    const res = await app.request(MAILBOX, { headers: BEARING_TOKEN }, armedEnv({ DEV_MAILBOX_TOKEN: undefined }));

    expect(res.status).toBe(404);
  });
});
// feature:email:end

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
