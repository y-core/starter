import { afterEach, describe, expect, it } from "bun:test";

import { AuthStoreError } from "@y-core/forge/auth";
import type { AuthSecondFactorRequirement } from "@y-core/forge/auth";
import { captureLogs, createFakeD1, createQuietChannel } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { purgeStaleTotpStores } from "../../../src/auth/app/auth";
import { SECOND_FACTOR_REQUIREMENTS } from "../../../src/auth/app/config";
import { CONFIG_ENV } from "../../env";

const SITE_ORIGIN = "https://example.com";

const ENV = { SITE_ORIGIN, ...CONFIG_ENV } as unknown as AppEnv;

describe("purgeStaleTotpStores", () => {
  const shipped = { ...SECOND_FACTOR_REQUIREMENTS };

  afterEach(() => {
    Object.assign(SECOND_FACTOR_REQUIREMENTS, shipped);
  });

  /** A database refusing every statement as an unreachable D1 would. */
  function unreachableDb() {
    return createFakeD1(undefined, { failOn: () => new Error("D1_ERROR: Network connection lost.") });
  }

  /** The `auth.totp-purge` records one purge over `db` logs. */
  async function purgeRecords(db: unknown) {
    const capture = captureLogs();
    await purgeStaleTotpStores({ ...ENV, DB: db } as unknown as AppEnv, [capture.channel]);
    return capture.records.filter((record) => record.message === "auth.totp-purge");
  }

  async function expectSkipped(requirement: AuthSecondFactorRequirement | "off"): Promise<void> {
    SECOND_FACTOR_REQUIREMENTS["totp-app"] = requirement;
    const db = createFakeD1();

    expect(await purgeRecords(db)).toEqual([]);
    expect(db.calls).toEqual([]);
  }

  it("sends no statement and logs nothing where the authenticator app is optional", async () => {
    await expectSkipped("optional");
  });

  it("sends no statement and logs nothing where the authenticator app is off", async () => {
    await expectSkipped("off");
  });

  it("sends its statements and logs one record where the authenticator app is mandatory, so the skip above is the requirement's doing", async () => {
    SECOND_FACTOR_REQUIREMENTS["totp-app"] = "mandatory";
    const db = createFakeD1();

    const records = await purgeRecords(db);

    expect(db.calls.length).toBeGreaterThan(0);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ level: "info", message: "auth.totp-purge", data: { purged: 0, kept: 0 } });
  });

  it("throws the store's refusal rather than reporting a purge the database never ran", async () => {
    SECOND_FACTOR_REQUIREMENTS["totp-app"] = "mandatory";
    const purged = purgeStaleTotpStores({ ...ENV, DB: unreachableDb() } as unknown as AppEnv, [createQuietChannel()]);

    await expect(purged).rejects.toBeInstanceOf(AuthStoreError);
    await expect(purged).rejects.toMatchObject({ code: "unavailable", cause: { kind: "transient" } });
  });

  it("logs nothing for a purge the store refused", async () => {
    SECOND_FACTOR_REQUIREMENTS["totp-app"] = "mandatory";
    const capture = captureLogs();

    await expect(purgeStaleTotpStores({ ...ENV, DB: unreachableDb() } as unknown as AppEnv, [capture.channel])).rejects.toBeInstanceOf(
      AuthStoreError,
    );
    expect(capture.records).toEqual([]);
  });
});
