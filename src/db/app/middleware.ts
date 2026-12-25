import type { MiddlewareContribution } from "@y-core/forge/app";

import type { AppEnv } from "../../app/types";
import { database } from "./db";

export function createDatabaseMiddleware(): MiddlewareContribution<AppEnv> {
  return { bindings: [database.spec], globals: database.globals };
}
