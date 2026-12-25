import { createQuietChannel } from "@y-core/forge/testing";

import { securityHeaders } from "../../src/app/config";
import type { AppLogChannels } from "../../src/app/types";
import { createWorker, createWorkerModule } from "../../src/worker";
import { createMinimumEnv } from "./bindings";

export const quietChannels: AppLogChannels = () => [createQuietChannel()];

export const app = createWorker(securityHeaders, createMinimumEnv(), quietChannels);

export const worker = createWorkerModule(() => app);
