import { captureLogs, createQuietChannel } from "@y-core/forge/testing";

import { securityHeaders } from "../../src/app/config";
import type { AppLogChannels } from "../../src/app/types";
import { createWorker } from "../../src/worker";
import { createMinimumEnv } from "./bindings";

export const quietChannels: AppLogChannels = () => [createQuietChannel()];

export const app = createWorker(securityHeaders, createMinimumEnv(), quietChannels);

/** An app whose records are captured; `causes` answers those that carry the error they were logged for. */
export function createLoggedApp() {
  const capture = captureLogs();
  const logged = createWorker(securityHeaders, createMinimumEnv(), () => [capture.channel]);
  return { logged, causes: () => capture.records.filter((record) => record.data?.error !== undefined) };
}
