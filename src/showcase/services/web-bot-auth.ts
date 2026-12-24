import { verifyWebBotAuth } from "@y-core/forge/security";
import type { WebBotAuthLabelResult } from "@y-core/forge/security";

import type { WebBotAuthDemo, WebBotAuthVerdict } from "../model/types";
import { EARLY_SECONDS, LATE_SECONDS, NARROW_TOLERANCE_SECONDS, WIDE_TOLERANCE_SECONDS } from "../model/web-bot-auth";

const AGENT = "https://agent.example";
const KEY_ID = "demo";
const LATE_CREATED_SECONDS = 600;
const EARLY_LIFETIME_SECONDS = 300;
const INVERTED_EXPIRY_SECONDS = 60;
const zeroSignature = btoa("\0".repeat(64));

type DemoLabel = "late" | "early" | "inverted";

function signatureInput(label: DemoLabel, created: number, expires: number): string {
  return `${label}=("@authority" "signature-agent";key="${label}");created=${created};expires=${expires};keyid="${KEY_ID}";tag="web-bot-auth"`;
}

function buildSignedRequest(targetUrl: string, nowSeconds: number): Request {
  const windows: [DemoLabel, number, number][] = [
    ["late", nowSeconds - LATE_CREATED_SECONDS, nowSeconds - LATE_SECONDS],
    ["early", nowSeconds + EARLY_SECONDS, nowSeconds + EARLY_SECONDS + EARLY_LIFETIME_SECONDS],
    ["inverted", nowSeconds, nowSeconds - INVERTED_EXPIRY_SECONDS],
  ];
  return new Request(targetUrl, {
    headers: {
      "signature-input": windows.map(([label, created, expires]) => signatureInput(label, created, expires)).join(", "),
      signature: windows.map(([label]) => `${label}=:${zeroSignature}:`).join(", "),
      "signature-agent": windows.map(([label]) => `${label}="${AGENT}"`).join(", "),
    },
  });
}

function toVerdict(result: WebBotAuthLabelResult): WebBotAuthVerdict {
  return result.outcome === "verified" ? "verified" : result.reason;
}

async function judge(request: Request, now: () => number, toleranceSeconds: number): Promise<Record<string, WebBotAuthVerdict>> {
  const judged = await verifyWebBotAuth(request, { lookupKey: () => Promise.resolve(undefined), toleranceSeconds, now });
  if (!judged.ok) throw new Error(judged.error.message);
  return Object.fromEntries(judged.data.map((result) => [result.label, toVerdict(result)]));
}

function verdictOf(verdicts: Record<string, WebBotAuthVerdict>, label: DemoLabel): WebBotAuthVerdict {
  const verdict = verdicts[label];
  if (verdict === undefined) throw new Error(`verifyWebBotAuth answered no verdict for the "${label}" label`);
  return verdict;
}

/** Judges one agent's late, early and inverted signature labels under the wide and then the narrow clock tolerance, no key ever resolving. */
export async function runWebBotAuthDemo(input: { targetUrl: string; now: () => number }): Promise<WebBotAuthDemo> {
  const request = buildSignedRequest(input.targetUrl, Math.floor(input.now() / 1000));
  const wide = await judge(request, input.now, WIDE_TOLERANCE_SECONDS);
  const narrow = await judge(request, input.now, NARROW_TOLERANCE_SECONDS);
  return {
    agent: AGENT,
    wideTolerance: WIDE_TOLERANCE_SECONDS,
    narrowTolerance: NARROW_TOLERANCE_SECONDS,
    lateWide: verdictOf(wide, "late"),
    lateNarrow: verdictOf(narrow, "late"),
    early: verdictOf(wide, "early"),
    inverted: verdictOf(wide, "inverted"),
  };
}
