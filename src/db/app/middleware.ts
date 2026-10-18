import type { MiddlewareContribution } from "../../app/middleware";
import { database } from "./db";

/** The database's part of the global chain: the `DB` binding it refuses to serve without, and the schema monitor. */
export function createDatabaseMiddleware(): MiddlewareContribution {
  return { bindings: [database.spec], globals: database.globals };
}
