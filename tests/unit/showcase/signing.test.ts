import { beforeAll, describe, expect, it } from "bun:test";

import { importKeyRing, parseKeyRingSecrets } from "@y-core/forge/crypto/keyring";
import type { KeyRing } from "@y-core/forge/crypto/keyring";
import { createWebhookSigning } from "@y-core/forge/security";

import type { SigningDemo } from "../../../src/showcase/model/types";
import { runSigningDemo } from "../../../src/showcase/services/signing";
import { SHOWCASE_SIGNED_URL_KEY_RING, SHOWCASE_WEBHOOK_SECRET } from "../../env";

const NOW = 1_795_348_800_000;
const MESSAGE_ID = "msg_2f6a1c9d";
const RECEIVER_URL = "https://example.com/showcase/platform/signing/webhook";

let ring: KeyRing;
let demo: SigningDemo;

beforeAll(async () => {
  ring = await importKeyRing(parseKeyRingSecrets(SHOWCASE_SIGNED_URL_KEY_RING));
  const secrets = [SHOWCASE_WEBHOOK_SECRET];
  demo = await runSigningDemo(
    {
      ring,
      webhooks: createWebhookSigning({ secrets, now: () => NOW }),
      staleWebhooks: createWebhookSigning({ secrets, now: () => NOW - 10 * 60_000 }),
    },
    { messageId: MESSAGE_ID, receiverUrl: RECEIVER_URL },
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
    expect(demo.pseudonym.pseudonym).toMatch(/^[0-9a-f]{64}$/);
    expect(demo.pseudonym.stable).toBe(true);
  });

  it("derives a different pseudonym for the same id under a different purpose", () => {
    expect(demo.pseudonym.otherPurpose).not.toBe(demo.pseudonym.purpose);
    expect(demo.pseudonym.otherPseudonym).toMatch(/^[0-9a-f]{64}$/);
    expect(demo.pseudonym.otherPseudonym).not.toBe(demo.pseudonym.pseudonym);
  });
});

describe("runSigningDemo — webhook signing", () => {
  it("verifies the signed request and answers the exact body that was signed", () => {
    expect(demo.webhook.id).toBe(MESSAGE_ID);
    expect(demo.webhook.headers["webhook-id"]).toBe(MESSAGE_ID);
    expect(demo.webhook.headers["webhook-timestamp"]).toBe(String(NOW / 1000));
    expect(demo.webhook.headers["webhook-signature"]).toMatch(/^v1,[A-Za-z0-9+/]+=*$/);
    expect(demo.webhook.verified).toBe("verified");
    expect(demo.webhook.verifiedBody).toBe(`{"event":"note.created","id":"${MESSAGE_ID}"}`);
  });

  it("refuses a changed body, a sender ten minutes behind, and a request without its signature header", () => {
    expect(demo.webhook.tamperedBody).toBe("signature-mismatch");
    expect(demo.webhook.stale).toBe("timestamp-too-old");
    expect(demo.webhook.missingHeader).toBe("missing-header");
  });
});
