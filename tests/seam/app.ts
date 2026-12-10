import { createQuietChannel } from "@y-core/forge/testing";

import { securityHeaders } from "../../src/app/config";
import type { AppLogChannels } from "../../src/app/types";
import { createWorker, createWorkerModule } from "../../src/worker";
import { createMinimumEnv } from "./bindings";

/** Channels that drop every record, for an app built in a spec that asserts on none of them. */
export const quietChannels: AppLogChannels = () => [createQuietChannel()];

/** The production app, logging nowhere, built against the minimum env as the worker module builds it from the first request's. */
export const app = createWorker(securityHeaders, createMinimumEnv(), quietChannels);

/** The production worker module over `app`. */
export const worker = createWorkerModule(() => app);
