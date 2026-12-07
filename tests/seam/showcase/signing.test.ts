import { describe, expect, it } from "bun:test";

import { findElement, findElements, readInnerMarkup } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { app } from "../app";
import { createMinimumEnv } from "../bindings";

const PAGE_URL = "https://example.com/showcase/platform/signing";

/** Each `<dt>`'s inner markup beside the `<dd>` at the same position — an unpaired one shows as `undefined`. */
const rowsOf = (html: string) => {
  const terms = findElements(html, "dt").map(readInnerMarkup);
  const values = findElements(html, "dd").map(readInnerMarkup);
  return Array.from({ length: Math.max(terms.length, values.length) }, (_, at) => [terms[at], values[at]] as const);
};

const valueOf = (rows: readonly (readonly [string | undefined, string | undefined])[], label: string) =>
  rows.filter(([dt]) => dt === label).map(([, dd]) => dd);

describe("GET /showcase/platform/signing", () => {
  it("renders every primitive's success and refusal, uncached", async () => {
    const res = await app.request(PAGE_URL, {}, createMinimumEnv());

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const main = findElement(await res.text(), "main");
    const rows = rowsOf(main);
    expect(valueOf(rows, "Opened")).toEqual(["4111 1111 1111 1111"]);
    expect(valueOf(rows, "One byte changed")).toEqual(["unopenable"]);
    expect(valueOf(rows, "Opened as row-2")).toEqual(["unopenable"]);
    expect(valueOf(rows, "Key id of a truncated frame")).toEqual(["None"]);
    expect(valueOf(rows, "Same value")).toEqual(["verified"]);
    expect(valueOf(rows, "Value changed to invite:43")).toEqual(["forged"]);
    expect(valueOf(rows, "Derived again")).toEqual(["Same pseudonym"]);
    expect(valueOf(rows, "As signed")).toEqual(["verified"]);
    expect(valueOf(rows, "Body changed")).toEqual(["signature-mismatch"]);
    expect(valueOf(rows, "Signed 10 minutes ago")).toEqual(["timestamp-too-old"]);
    expect(valueOf(rows, "Signature header removed")).toEqual(["missing-header"]);
  });

  it("derives a different pseudonym under the other purpose", async () => {
    const rows = rowsOf(findElement(await (await app.request(PAGE_URL, {}, createMinimumEnv())).text(), "main"));

    const [pseudonym] = valueOf(rows, "Pseudonym");
    const [otherPseudonym] = valueOf(rows, "Under another purpose");
    expect(pseudonym).toMatch(/^[0-9a-f]{64}$/);
    expect(otherPseudonym).toMatch(/^[0-9a-f]{64}$/);
    expect(otherPseudonym).not.toBe(pseudonym);
  });

  it("answers 500 when SHOWCASE_WEBHOOK_SECRET is not a whsec_ secret", async () => {
    const env = { ...createMinimumEnv(), SHOWCASE_WEBHOOK_SECRET: "not-a-webhook-secret" } as unknown as AppEnv;

    const res = await app.request(PAGE_URL, {}, env);

    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("not-a-webhook-secret");
  });
});
