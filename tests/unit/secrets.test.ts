import { describe, expect, it } from "bun:test";

import { checkSecretFixtures } from "@y-core/forge/config";

import { secrets } from "../../src/app/secrets";
import { fixtures } from "../../src/app/secrets.fixtures";

describe("the secrets declaration", () => {
  it("holds a valid committed fixture for every declared secret", () => {
    expect(checkSecretFixtures(secrets, fixtures)).toEqual({ ok: true, data: undefined });
  });
});
