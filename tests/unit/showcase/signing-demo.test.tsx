/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { findElement, findElements, readInnerMarkup, render } from "@y-core/forge/testing";

import type { SigningDemo } from "../../../src/showcase/model/types";
import { SigningDemoView } from "../../../src/showcase/views/signing-demo";

const SAMPLE = "4111 1111 1111 1111";

const demo: SigningDemo = {
  sealing: {
    sample: SAMPLE,
    keyId: "kid12345",
    sealedBytes: 53,
    opened: SAMPLE,
    tampered: "unopenable",
    otherRow: "unopenable",
    truncatedKeyId: null,
  },
  signing: { value: "invite:42", signature: "kid12345.c2lnbmF0dXJl", verified: "verified", tampered: "forged" },
  pseudonym: {
    value: "user-123",
    purpose: "showcase-log-user",
    pseudonym: "a".repeat(64),
    stable: true,
    otherPurpose: "showcase-analytics-user",
    otherPseudonym: "b".repeat(64),
  },
  webhook: {
    id: "msg_1",
    headers: { "webhook-id": "msg_1", "webhook-timestamp": "1795348800", "webhook-signature": "v1,c2lnbmF0dXJl" },
    verified: "verified",
    verifiedBody: '{"event":"note.created","id":"msg_1"}',
    tamperedBody: "signature-mismatch",
    stale: "timestamp-too-old",
    missingHeader: "missing-header",
  },
  webBotAuth: {
    agent: "https://agent.example",
    wideTolerance: 300,
    narrowTolerance: 60,
    lateWide: "unknown-key",
    lateNarrow: "expired",
    early: "not-yet-valid",
    inverted: "expires-before-created",
  },
};

const rowsOf = (html: string) => {
  const terms = findElements(html, "dt").map(readInnerMarkup);
  const values = findElements(html, "dd").map(readInnerMarkup);
  return Array.from({ length: Math.max(terms.length, values.length) }, (_, at) => [terms[at], values[at]] as const);
};

const panelOf = async (id: string, data: SigningDemo = demo) => findElement(await render(<SigningDemoView data={data} />), "section", `id="${id}"`);

const panelRows = async (id: string) => rowsOf(await panelOf(id));

describe("SigningDemoView", () => {
  it("shows the sealed sample opening, then each sealing refusal", async () => {
    expect(await panelRows("signing-sealing")).toEqual([
      ["Sample value", SAMPLE],
      ["Sealed under key", "kid12345"],
      ["Sealed frame", "53 bytes"],
      ["Opened", SAMPLE],
      ["One byte changed", "unopenable"],
      ["Opened as row-2", "unopenable"],
      ["Key id of a truncated frame", "None"],
    ]);
  });

  it("shows the signed value verifying, then forged for a changed value", async () => {
    expect(await panelRows("signing-values")).toEqual([
      ["Signed value", "invite:42"],
      ["Signature", "kid12345.c2lnbmF0dXJl"],
      ["Same value", "verified"],
      ["Value changed to invite:43", "forged"],
    ]);
  });

  it("shows the pseudonym stable under one purpose and the other purpose's pseudonym", async () => {
    expect(await panelRows("signing-pseudonym")).toEqual([
      ["User id", "user-123"],
      ["Purpose", "showcase-log-user"],
      ["Pseudonym", "a".repeat(64)],
      ["Derived again", "Same pseudonym"],
      ["Another purpose", "showcase-analytics-user"],
      ["Under another purpose", "b".repeat(64)],
    ]);
  });

  it("shows the webhook headers and its verified body, then each webhook refusal", async () => {
    expect(await panelRows("signing-webhook")).toEqual([
      ["webhook-id", "msg_1"],
      ["webhook-timestamp", "1795348800"],
      ["webhook-signature", "v1,c2lnbmF0dXJl"],
      ["As signed", "verified"],
      ["Verified body", "{&quot;event&quot;:&quot;note.created&quot;,&quot;id&quot;:&quot;msg_1&quot;}"],
      ["Body changed", "signature-mismatch"],
      ["Signed 10 minutes ago", "timestamp-too-old"],
      ["Signature header removed", "missing-header"],
    ]);
  });

  it("shows the Web Bot Auth agent, its two tolerances and each label's verdict", async () => {
    expect(await panelRows("signing-web-bot-auth")).toEqual([
      ["Signature-Agent", "https://agent.example"],
      ["Tolerances", "300 s, 60 s"],
      ["Expired 2 minutes ago, 300 s tolerance", "unknown-key"],
      ["Expired 2 minutes ago, 60 s tolerance", "expired"],
      ["Created 10 minutes from now", "not-yet-valid"],
      ["Expires before it was created", "expires-before-created"],
    ]);
  });

  it("shows the unset notice in place of the webhook facts while SHOWCASE_WEBHOOK_SECRET is unset", async () => {
    const panel = await panelOf("signing-webhook", { ...demo, webhook: null });

    expect(readInnerMarkup(findElement(panel, "div", 'data-slot="alert-title"'))).toBe("SHOWCASE_WEBHOOK_SECRET is not set");
    expect(rowsOf(panel)).toEqual([]);
  });

  it("shows the sealed sample only as the input and the opened value", async () => {
    const html = await render(<SigningDemoView data={demo} />);
    expect(html.split(SAMPLE).length - 1).toBe(2);
  });
});
