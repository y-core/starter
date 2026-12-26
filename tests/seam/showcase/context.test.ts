import { describe, expect, it } from "bun:test";

import { findElement, findElements, readInnerMarkup } from "@y-core/forge/testing";

import { app } from "../app";
import { createMinimumEnv } from "../bindings";

const PAGE_URL = "https://example.com/showcase/platform/context";

const minimumEnv = createMinimumEnv();

const factOf = (main: string, label: string) => new RegExp(`<dt[^>]*>${label}</dt>\\s*<dd[^>]*>([^<]*)</dd>`).exec(main)?.[1];

const recordsOf = (main: string) => findElements(main, "li", "data-log-record");

async function mainOf(url: string): Promise<string> {
  const res = await app.request(url, {}, minimumEnv);
  expect(res.status).toBe(200);
  return findElement(await res.text(), "main");
}

describe("GET /showcase/platform/context", () => {
  it("shows the matched pattern, with no sample segment, and the value the route's middleware set", async () => {
    const main = await mainOf(PAGE_URL);

    expect(factOf(main, "Route pattern")).toBe("/showcase/platform/context(/:sample)");
    expect(factOf(main, "Sample segment")).toBe("None");
    expect(factOf(main, "Context variable")).toBe("Set by the route&#39;s stampContext middleware");
  });

  it("shows the same pattern when the optional segment is present, and the segment it captured", async () => {
    const main = await mainOf(`${PAGE_URL}/alpha`);

    expect(factOf(main, "Route pattern")).toBe("/showcase/platform/context(/:sample)");
    expect(factOf(main, "Sample segment")).toBe("alpha");
  });

  it("shows the handler's one record with its email masked and the demo address nowhere on the page", async () => {
    const res = await app.request(PAGE_URL, {}, minimumEnv);
    const html = await res.text();
    const records = recordsOf(findElement(html, "main"));

    expect(records).toHaveLength(1);
    expect(readInnerMarkup(findElement(records[0] ?? "", "p"))).toBe("info · showcase-context · Context page rendered");
    expect(factOf(records[0] ?? "", "email")).toBe("[redacted]");
    expect(factOf(records[0] ?? "", "sample")).toBe("null");
    // warden-allow apps-code-review-substring-markup — the address's absence from anywhere in the page
    expect(html).not.toContain("ada@example.com");
  });

  it("keeps each request's records to itself, however the requests interleave", async () => {
    const [alpha, beta] = await Promise.all([mainOf(`${PAGE_URL}/alpha`), mainOf(`${PAGE_URL}/beta`)]);
    const gamma = await mainOf(`${PAGE_URL}/gamma`);

    expect(recordsOf(alpha).map((record) => factOf(record, "sample"))).toEqual(["alpha"]);
    expect(recordsOf(beta).map((record) => factOf(record, "sample"))).toEqual(["beta"]);
    expect(recordsOf(gamma).map((record) => factOf(record, "sample"))).toEqual(["gamma"]);
  });
});
