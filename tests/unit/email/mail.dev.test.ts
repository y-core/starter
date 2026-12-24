import { afterEach, describe, expect, it } from "bun:test";

import type { MailMessage } from "@y-core/forge/services/mail";
import { captureLogs } from "@y-core/forge/testing";

import { configStore } from "../../../src/app/config";
import { devMailbox, devMailer } from "../../../src/email/services/mail.dev";
import { CONFIG_ENV } from "../../env";

const flags = globalThis as { __FORGE_DEV__?: unknown };

const config = configStore.get({ SITE_ORIGIN: "https://example.com", ...CONFIG_ENV });

function enquiryTo(to: string): MailMessage {
  return { to: [to], subject: "Enquiry from Jane Example", html: "<p>Hello</p>" };
}

afterEach(() => {
  delete flags.__FORGE_DEV__;
});

describe("devMailer", () => {
  it("keeps an armed build's message in the dev mailbox, delivering it nowhere", async () => {
    flags.__FORGE_DEV__ = true;

    const sent = await devMailer(config, captureLogs().logger).send(enquiryTo("armed@example.com"));

    expect(sent).toEqual({ ok: true, data: { provider: "dev", messageId: null } });
    expect(devMailbox.list("armed@example.com")[0]?.subject).toBe("Enquiry from Jane Example");
  });

  it("keeps nothing in an unarmed run", async () => {
    const before = devMailbox.list().length;

    const sent = await devMailer(config, captureLogs().logger).send(enquiryTo("unarmed@example.com"));

    expect(sent.ok).toBe(true);
    expect(devMailbox.list()).toHaveLength(before);
  });
});
