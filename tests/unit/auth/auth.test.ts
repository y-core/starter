import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

const TABLES = new URL("../../../config/db/tables.ts", import.meta.url);

describe("the deletion cron's no-op handler and unconditional gap reconcile", () => {
  it("hold only while no composed table declares a user_id column, which a deleted account's rows would need removing from", () => {
    expect(readFileSync(TABLES, "utf-8")).not.toMatch(/\buser_id\??:/);
  });
});
