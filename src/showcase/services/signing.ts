import { deriveAtRestKeyId, derivePseudonym, openAtRest, sealAtRest, signKeyRingValue, verifyKeyRingValue } from "@y-core/forge/crypto/keyring";
import type { AtRestOpened, AtRestRefusal, KeyRing } from "@y-core/forge/crypto/keyring";
import type { Result } from "@y-core/forge/result";
import type { VerifiedWebhook, WebhookRefusal, WebhookSigning } from "@y-core/forge/security";

import type { ShowcaseWebhooks } from "../app/middleware";
import type { SigningDemo, WebhookDemo } from "../model/types";
import { runWebBotAuthDemo } from "./web-bot-auth";

const SEALED_SAMPLE = "4111 1111 1111 1111";
const SEAL_PURPOSE = "showcase-column";
const SIGNED_VALUE = "invite:42";
const FORGED_VALUE = "invite:43";
const SIGN_PURPOSE = "showcase-link";
const PSEUDONYM_VALUE = "user-123";
const PSEUDONYM_PURPOSE = "showcase-log-user";
const OTHER_PSEUDONYM_PURPOSE = "showcase-analytics-user";
const TRUNCATED_FRAME_BYTES = 10;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const rowContext = (row: string) => encoder.encode(`showcase_notes:${row}`);

function openedOrRefusal(opened: Result<AtRestOpened, AtRestRefusal>): AtRestRefusal | "opened" {
  return opened.ok ? "opened" : opened.error;
}

function webhookVerdict(verified: Result<VerifiedWebhook, WebhookRefusal>): "verified" | WebhookRefusal {
  return verified.ok ? "verified" : verified.error;
}

function withLastByteFlipped(frame: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const copy = frame.slice();
  copy[copy.length - 1] = (copy[copy.length - 1] ?? 0) ^ 0xff;
  return copy;
}

async function runSealing(ring: KeyRing): Promise<SigningDemo["sealing"]> {
  const binding = { purpose: SEAL_PURPOSE, context: rowContext("row-1") };
  const frame = await sealAtRest(ring, binding, encoder.encode(SEALED_SAMPLE));
  const opened = await openAtRest(ring, binding, frame);
  if (!opened.ok) throw new Error(`showcase sealed sample was refused as ${opened.error}`);
  return {
    sample: SEALED_SAMPLE,
    keyId: opened.data.kid,
    sealedBytes: frame.byteLength,
    opened: decoder.decode(opened.data.plaintext),
    tampered: openedOrRefusal(await openAtRest(ring, binding, withLastByteFlipped(frame))),
    otherRow: openedOrRefusal(await openAtRest(ring, { purpose: SEAL_PURPOSE, context: rowContext("row-2") }, frame)),
    truncatedKeyId: deriveAtRestKeyId(frame.slice(0, TRUNCATED_FRAME_BYTES)) ?? null,
  };
}

async function runSigning(ring: KeyRing): Promise<SigningDemo["signing"]> {
  const signature = await signKeyRingValue(ring, { purpose: SIGN_PURPOSE, value: SIGNED_VALUE });
  return {
    value: SIGNED_VALUE,
    signature,
    verified: await verifyKeyRingValue(ring, { purpose: SIGN_PURPOSE, value: SIGNED_VALUE }, signature),
    tampered: await verifyKeyRingValue(ring, { purpose: SIGN_PURPOSE, value: FORGED_VALUE }, signature),
  };
}

async function runPseudonym(ring: KeyRing): Promise<SigningDemo["pseudonym"]> {
  const pseudonym = await derivePseudonym(ring, { purpose: PSEUDONYM_PURPOSE, value: PSEUDONYM_VALUE });
  const again = await derivePseudonym(ring, { purpose: PSEUDONYM_PURPOSE, value: PSEUDONYM_VALUE });
  return {
    value: PSEUDONYM_VALUE,
    purpose: PSEUDONYM_PURPOSE,
    pseudonym,
    stable: again === pseudonym,
    otherPurpose: OTHER_PSEUDONYM_PURPOSE,
    otherPseudonym: await derivePseudonym(ring, { purpose: OTHER_PSEUDONYM_PURPOSE, value: PSEUDONYM_VALUE }),
  };
}

async function runWebhook(keys: ShowcaseWebhooks, input: { messageId: string; receiverUrl: string }): Promise<WebhookDemo> {
  const { webhooks, staleWebhooks } = keys;
  const body = JSON.stringify({ event: "note.created", id: input.messageId });
  const deliver = (signer: Record<string, string>, payload: string) =>
    new Request(input.receiverUrl, { method: "POST", body: payload, headers: { ...signer, "content-type": "application/json" } });
  const signWith = (signing: WebhookSigning) => signing.sign({ id: input.messageId, body });

  const headers = await signWith(webhooks);
  const verified = await webhooks.verify(deliver(headers, body));
  const unsigned = { "webhook-id": headers["webhook-id"], "webhook-timestamp": headers["webhook-timestamp"] };
  return {
    id: input.messageId,
    headers,
    verified: webhookVerdict(verified),
    verifiedBody: verified.ok ? decoder.decode(verified.data.body) : null,
    tamperedBody: webhookVerdict(await webhooks.verify(deliver(headers, body.replace("note.created", "note.deleted")))),
    stale: webhookVerdict(await webhooks.verify(deliver(await signWith(staleWebhooks), body))),
    missingHeader: webhookVerdict(await webhooks.verify(deliver(unsigned, body))),
  };
}

/** Seals, signs, pseudonymizes, webhook-signs and Web Bot Auth-judges fixed samples, answering each primitive's success beside its refusals; no webhook without its keys. */
export async function runSigningDemo(
  keys: { ring: KeyRing; webhook: ShowcaseWebhooks | null },
  input: { messageId: string; receiverUrl: string; now: () => number },
): Promise<SigningDemo> {
  return {
    sealing: await runSealing(keys.ring),
    signing: await runSigning(keys.ring),
    pseudonym: await runPseudonym(keys.ring),
    webhook: keys.webhook === null ? null : await runWebhook(keys.webhook, input),
    webBotAuth: await runWebBotAuthDemo({ targetUrl: input.receiverUrl, now: input.now }),
  };
}
