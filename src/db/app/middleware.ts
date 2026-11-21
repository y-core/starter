import type { MiddlewareContribution } from "@y-core/forge/app";

import type { AppEnv } from "../../app/types";
import { database } from "./db";

/** The database's part of the global chain: the `DB` binding it refuses to serve without, and the schema monitor. */
export function createDatabaseMiddleware(): MiddlewareContribution<AppEnv> {
  return { bindings: [database.spec], globals: database.globals };
}
