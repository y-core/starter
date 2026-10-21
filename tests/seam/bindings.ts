import { fakeD1 } from "@y-core/forge/testing"; // feature:db
import { fakeKV } from "@y-core/forge/testing"; // feature:auth
import { fakeR2 } from "@y-core/forge/testing"; // feature:uploads
/** Fresh fakes for every binding the global chain refuses to serve without. */
export function createTestBindings(): Record<string, unknown> {
  const bindings: Record<string, unknown> = {};
  bindings.DB = fakeD1(); // feature:db
  bindings.AUTH_KV = fakeKV(); // feature:auth
  bindings.UPLOADS = fakeR2(); // feature:uploads
  return bindings;
}
