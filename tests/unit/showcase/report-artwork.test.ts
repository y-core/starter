import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

import { createPdfImage } from "@y-core/forge/render/pdf";
import { createTestContext, createFakeAssetsFetcher } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { loadReportArtwork } from "../../../src/showcase/services/report-artwork";
import { createTestEnv } from "../../env";

const MARK = { width: 40, height: 40, paths: [{ commands: [{ op: "rect", x: 0, y: 0, width: 40, height: 40 }], fill: [0, 0, 0] }] };

const chartPng = new Uint8Array(readFileSync("src/showcase/assets/report-chart.png"));

const MARK_PATH = "/assets/marks/report-mark.json";
const CHART_PATH = "/assets/img/report-chart.png";

type BuiltFiles = Parameters<typeof createFakeAssetsFetcher>[0];

function contextServing(files: BuiltFiles) {
  return createTestContext<AppEnv>(new Request("https://example.com/showcase/pdf/report"), {
    env: createTestEnv({ ASSETS: createFakeAssetsFetcher(files) }),
  });
}

const builtFiles: BuiltFiles = { [MARK_PATH]: JSON.stringify(MARK), [CHART_PATH]: chartPng };

const messageOf = async (files: BuiltFiles) => {
  const loaded = await loadReportArtwork(contextServing(files));
  return loaded.ok ? null : loaded.error.message;
};

describe("loadReportArtwork", () => {
  it("answers the checked mark and the decoded chart the asset build wrote", async () => {
    const chart = await createPdfImage(chartPng);
    if (!chart.ok) throw new Error(chart.error.message);
    expect(await loadReportArtwork(contextServing(builtFiles))).toEqual({ ok: true, data: { mark: MARK, chart: chart.data } });
  });

  it("fails naming the asset the build did not serve", async () => {
    expect(await messageOf({ [CHART_PATH]: chartPng })).toBe("the report cannot load marks/report-mark.json: 404");
  });

  it("fails with a SyntaxError on a mark that is not JSON", async () => {
    const loaded = await loadReportArtwork(contextServing({ ...builtFiles, [MARK_PATH]: "not json" }));
    expect(loaded.ok ? null : loaded.error.name).toBe("SyntaxError");
  });

  it("fails on a mark whose JSON is not artwork", async () => {
    expect(await messageOf({ ...builtFiles, [MARK_PATH]: JSON.stringify({ width: 40 }) })).toBe(
      "the report mark cannot be drawn: the artwork is malformed at height",
    );
  });

  it("fails on a chart that is neither a PNG nor a JPEG", async () => {
    expect(await messageOf({ ...builtFiles, [CHART_PATH]: "GIF89a" })).toBe(
      "the report chart cannot embed: the bytes begin with neither a PNG nor a JPEG signature; those are the two this engine embeds",
    );
  });

  it("fails rather than throwing when the ASSETS fetch rejects", async () => {
    const ASSETS = { fetch: async () => Promise.reject(new Error("binding unavailable")) };
    const c = createTestContext<AppEnv>(new Request("https://example.com/showcase/pdf/report"), { env: createTestEnv({ ASSETS }) });
    expect(await loadReportArtwork(c)).toEqual({ ok: false, error: new Error("binding unavailable") });
  });
});
