import { describe, expect, it } from "bun:test";

import { importKeyRing, parseKeyRingSecrets } from "@y-core/forge/crypto/keyring";

import { configStore } from "../../../src/app/config";
import { CONFIG_ENV, SIGNED_URL_KEY_RING } from "../../env";

const SITE_ORIGIN = "https://example.com";

const ROTATED_IN = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90";

function envWith(ring: string | undefined): Record<string, unknown> {
  const { SIGNED_URL_KEY_RING: _dropped, ...rest } = CONFIG_ENV;
  return ring === undefined ? { SITE_ORIGIN, ...rest } : { SITE_ORIGIN, ...rest, SIGNED_URL_KEY_RING: ring };
}

describe("configStore — uploads.signedUrlKeyRing", () => {
  it("refuses an environment carrying no signed-URL ring", () => {
    expect(() => configStore.get(envWith(undefined))).toThrow();
  });

  it("refuses a secret shorter than 32 bytes of hex", () => {
    expect(() => configStore.get(envWith(SIGNED_URL_KEY_RING.slice(0, 62)))).toThrow();
  });

  it("refuses a secret of the right length that is not hex", () => {
    expect(() => configStore.get(envWith(`${SIGNED_URL_KEY_RING.slice(0, 63)}g`))).toThrow();
  });

  it("reads the fixture ring through", () => {
    expect(configStore.get(envWith(SIGNED_URL_KEY_RING)).uploads.signedUrlKeyRing).toBe(SIGNED_URL_KEY_RING);
  });

  it("accepts a two-secret ring, newest first, that imports as two keys", async () => {
    const ring = `${ROTATED_IN},${SIGNED_URL_KEY_RING}`;

    const secrets = parseKeyRingSecrets(configStore.get(envWith(ring)).uploads.signedUrlKeyRing);
    const imported = await importKeyRing(secrets);

    expect(secrets).toEqual([ROTATED_IN, SIGNED_URL_KEY_RING]);
    expect(Object.keys(imported.keys).length).toBe(2);
  });
});
