import { describe, expect, it } from "bun:test";

import { checkSecretFixtures } from "@y-core/forge/config";
import { listSecretBindingNames } from "@y-core/forge/config"; /* feature:showcase */

import { secrets } from "../../src/app/secrets";
import { fixtures } from "../../src/app/secrets.fixtures";

describe("the secrets declaration", () => {
  it("holds a valid committed fixture for every declared secret", () => {
    expect(checkSecretFixtures(secrets, fixtures)).toEqual({ ok: true, data: undefined });
  });

  // feature:showcase:begin
  it("declares SHOWCASE_WEBHOOK_SECRET optional, so a deployment may leave it unset", () => {
    const names = listSecretBindingNames(secrets.definitions);
    const { SHOWCASE_WEBHOOK_SECRET: _unset, ...withoutWebhook } = fixtures;

    // warden-allow apps-code-review-substring-markup — membership in an array of secret names
    expect(names.optional).toContain("SHOWCASE_WEBHOOK_SECRET");
    // warden-allow apps-code-review-substring-markup — membership in an array of secret names
    expect(names.required).not.toContain("SHOWCASE_WEBHOOK_SECRET");
    expect(checkSecretFixtures(secrets, withoutWebhook)).toEqual({ ok: true, data: undefined });
  });
  // feature:showcase:end
});
