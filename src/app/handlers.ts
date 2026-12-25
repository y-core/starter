import { createHandlerFactory } from "@y-core/forge/app";

import type { AppConfig, AppEnv } from "./types";

export const { definePage, defineAction } = createHandlerFactory<AppEnv, AppConfig>();
