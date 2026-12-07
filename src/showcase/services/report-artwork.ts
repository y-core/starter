import { assets } from "@assets";
import type { AppContext } from "@y-core/forge/context";
import { createPdfImage, readPdfArtwork } from "@y-core/forge/render/pdf";
import { err, ok, captureResult } from "@y-core/forge/result";
import type { Result } from "@y-core/forge/result";

import type { AppEnv } from "../../app/types";
import { REPORT_ASSETS } from "../model/report";
import type { ReportArtwork } from "../model/types";

async function fetchBuiltAsset(c: AppContext<AppEnv>, key: string): Promise<Result<Response>> {
  const fetched = await captureResult(c.env.ASSETS.fetch(new URL(assets.path(key), c.url)));
  if (!fetched.ok) return fetched;
  return fetched.data.ok ? fetched : err(new Error(`the report cannot load ${key}: ${fetched.data.status}`));
}

/** Loads the report's letterhead mark and chart from the asset build's output, checking the mark and decoding the chart. */
export async function loadReportArtwork(c: AppContext<AppEnv>): Promise<Result<ReportArtwork>> {
  const [markRes, chartRes] = await Promise.all([fetchBuiltAsset(c, REPORT_ASSETS.mark), fetchBuiltAsset(c, REPORT_ASSETS.chart)]);
  if (!markRes.ok) return markRes;
  if (!chartRes.ok) return chartRes;
  const json = await captureResult(markRes.data.json());
  if (!json.ok) return json;
  const mark = readPdfArtwork(json.data);
  if (!mark.ok) return err(new Error(`the report mark cannot be drawn: ${mark.error.message}`));
  const chart = await createPdfImage(new Uint8Array(await chartRes.data.arrayBuffer()));
  if (!chart.ok) return err(new Error(`the report chart cannot embed: ${chart.error.message}`));
  return ok({ mark: mark.data, chart: chart.data });
}
