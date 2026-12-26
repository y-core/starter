import { beforeAll, describe, expect, it } from "bun:test";

import { importKeyRing } from "@y-core/forge/crypto/keyring";
import type { KeyRing } from "@y-core/forge/crypto/keyring";
import { createWebhookSigning } from "@y-core/forge/security";

import type { SigningDemo, WebhookDemo } from "../../../src/showcase/model/types";
import { runSigningDemo } from "../../../src/showcase/services/signing";
import { APP_KEY_SLOTS, SHOWCASE_WEBHOOK_SECRET } from "../../env";

const NOW = 1_795_348_800_000;
const MESSAGE_ID = "msg_2f6a1c9d";
const RECEIVER_URL = "https://example.com/showcase/platform/signing/webhook";

let ring: KeyRing;
let demo: SigningDemo;

function webhookOf(signed: SigningDemo): WebhookDemo {
  if (signed.webhook === null) throw new Error("signing fixture: the demo ran without its webhook keys");
  return signed.webhook;
}

beforeAll(async () => {
  ring = await importKeyRing(APP_KEY_SLOTS);
  const secrets = [SHOWCASE_WEBHOOK_SECRET];
  demo = await runSigningDemo(
    {
      ring,
      webhook: {
        webhooks: createWebhookSigning({ secrets, now: () => NOW }),
        staleWebhooks: createWebhookSigning({ secrets, now: () => NOW - 10 * 60_000 }),
      },
    },
    { messageId: MESSAGE_ID, receiverUrl: RECEIVER_URL, now: () => NOW },
  );
});

describe("runSigningDemo — at-rest sealing", () => {
  it("opens the sealed sample under the ring's active key", () => {
    expect(demo.sealing.sample).toBe("4111 1111 1111 1111");
    expect(demo.sealing.opened).toBe("4111 1111 1111 1111");
    expect(demo.sealing.keyId).toBe(ring.activeKeyId);
    expect(demo.sealing.sealedBytes).toBeGreaterThan(demo.sealing.sample.length);
  });

  it("refuses a frame with one byte changed, the frame read as another row, and names no key for a truncated frame", () => {
    expect(demo.sealing.tampered).toBe("unopenable");
    expect(demo.sealing.otherRow).toBe("unopenable");
    expect(demo.sealing.truncatedKeyId).toBeNull();
  });
});

describe("runSigningDemo — value signing", () => {
  it("verifies the signed value under a signature naming the active key", () => {
    expect(demo.signing.value).toBe("invite:42");
    expect(demo.signing.verified).toBe("verified");
    expect(demo.signing.signature.startsWith(`${ring.activeKeyId}.`)).toBe(true);
  });

  it("answers forged when the signature is checked against a changed value", () => {
    expect(demo.signing.tampered).toBe("forged");
  });
});

describe("runSigningDemo — pseudonyms", () => {
  it("derives the same 64-hex pseudonym for the same id under one purpose", () => {
    expect(demo.pseudonym.value).toBe("user-123");
    expect(demo.pseudonym.purpose).toBe("showcase-log-user");
    // warden-allow apps-code-review-substring-markup — a derived hex digest, matched by its shape
    expect(demo.pseudonym.pseudonym).toMatch(/^[0-9a-f]{64}$/);
    expect(demo.pseudonym.stable).toBe(true);
  });

  it("derives a different pseudonym for the same id under a different purpose", () => {
    expect(demo.pseudonym.otherPurpose).not.toBe(demo.pseudonym.purpose);
    // warden-allow apps-code-review-substring-markup — a derived hex digest, matched by its shape
    expect(demo.pseudonym.otherPseudonym).toMatch(/^[0-9a-f]{64}$/);
    expect(demo.pseudonym.otherPseudonym).not.toBe(demo.pseudonym.pseudonym);
  });
});

describe("runSigningDemo — webhook signing", () => {
  it("verifies the signed request and answers the exact body that was signed", () => {
    const webhook = webhookOf(demo);
    expect(webhook.id).toBe(MESSAGE_ID);
    expect(webhook.headers["webhook-id"]).toBe(MESSAGE_ID);
    expect(webhook.headers["webhook-timestamp"]).toBe(String(NOW / 1000));
    // warden-allow apps-code-review-substring-markup — a signature header, matched by its shape
    expect(webhook.headers["webhook-signature"]).toMatch(/^v1,[A-Za-z0-9+/]+=*$/);
    expect(webhook.verified).toBe("verified");
    expect(webhook.verifiedBody).toBe(`{"event":"note.created","id":"${MESSAGE_ID}"}`);
  });

  it("refuses a changed body, a sender ten minutes behind, and a request without its signature header", () => {
    const webhook = webhookOf(demo);
    expect(webhook.tamperedBody).toBe("signature-mismatch");
    expect(webhook.stale).toBe("timestamp-too-old");
    expect(webhook.missingHeader).toBe("missing-header");
  });
});

describe("runSigningDemo — Web Bot Auth", () => {
  it("judges the demo labels against the clock it is given", () => {
    expect([demo.webBotAuth.lateWide, demo.webBotAuth.lateNarrow]).toEqual(["unknown-key", "expired"]);
  });
});

describe("runSigningDemo — without SHOWCASE_WEBHOOK_SECRET", () => {
  it("answers no webhook panel, and still runs every key-ring primitive", async () => {
    const unset = await runSigningDemo({ ring, webhook: null }, { messageId: MESSAGE_ID, receiverUrl: RECEIVER_URL, now: () => NOW });

    expect(unset.webhook).toBeNull();
    expect([unset.sealing.opened, unset.signing.verified, unset.pseudonym.stable]).toEqual(["4111 1111 1111 1111", "verified", true]);
  });
});
