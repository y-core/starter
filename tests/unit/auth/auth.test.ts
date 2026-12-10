import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

const TABLES = new URL("../../../config/db/tables.ts", import.meta.url);

describe("pullAuthDeletions' no-op handler and cursor-only gap skip", () => {
  it("hold only while no composed table declares a user_id column, which a deleted account's rows would need removing from", () => {
    expect(readFileSync(TABLES, "utf-8")).not.toMatch(/\buser_id\??:/);
  });
});
