import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";

import { importKeyRing } from "@y-core/forge/crypto/keyring";
import { verifySignedObjectUrl } from "@y-core/forge/storage/r2";
import { createTestContext, fakeR2 } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { readObjectWithLink, serveStoredObject, writeShowcaseObject } from "../../../src/showcase/services/r2-objects";
import { SHOWCASE_SIGNED_URL_KEY_RING } from "../../env";

const NOW = 1_795_348_800_000;
const LINK_BASE = "https://example.com/showcase/platform/r2/download";
const BODY = "Written by the forge showcase at 2026-11-22T12:00:00.000Z.\n";

function contextOver(bucket: ReturnType<typeof fakeR2>, url = "https://example.com/showcase/platform/r2") {
  return createTestContext<AppEnv>(new Request(url), { env: { SHOWCASE_BUCKET: bucket } as unknown as AppEnv });
}

beforeEach(() => {
  setSystemTime(new Date(NOW));
});

afterEach(() => {
  setSystemTime();
});

describe("writeShowcaseObject", () => {
  it("writes the text object under the showcase prefix and its server-chosen key", async () => {
    const bucket = fakeR2();

    expect(await writeShowcaseObject(contextOver(bucket), { now: () => NOW })).toEqual({ ok: true, data: undefined });

    const stored = await bucket.get("showcase/r2-object.txt");
    expect(await stored?.text()).toBe(BODY);
    expect(stored?.httpMetadata?.contentType).toBe("text/plain; charset=utf-8");
  });
});

describe("readObjectWithLink", () => {
  it("answers that no object is stored yet, writing nothing", async () => {
    const bucket = fakeR2();
    const ring = await importKeyRing([SHOWCASE_SIGNED_URL_KEY_RING]);

    expect(await readObjectWithLink(contextOver(bucket), { ring, linkBase: LINK_BASE })).toEqual({ ok: true, data: { stored: false } });
    expect((await bucket.list()).objects).toEqual([]);
  });

  it("answers the stored object's key and size, and a link that expires 15 minutes on and verifies to that key", async () => {
    const ring = await importKeyRing([SHOWCASE_SIGNED_URL_KEY_RING]);
    const bucket = fakeR2({ "showcase/r2-object.txt": BODY });

    const result = await readObjectWithLink(contextOver(bucket), { ring, linkBase: LINK_BASE });

    if (!result.ok || !result.data.stored) throw new Error("readObjectWithLink found no object");
    const link = new URL(result.data.link);
    expect({ key: result.data.key, size: result.data.size, expiresAt: result.data.expiresAt }).toEqual({
      key: "r2-object.txt",
      size: 59,
      expiresAt: 1_795_349_700_000,
    });
    expect(`${link.origin}${link.pathname}`).toBe(LINK_BASE);
    expect([link.searchParams.get("key"), link.searchParams.get("exp")]).toEqual(["r2-object.txt", "1795349700"]);
    expect(await verifySignedObjectUrl(ring, result.data.link)).toEqual({ ok: true, data: "r2-object.txt" });
  });
});

describe("serveStoredObject", () => {
  it("serves the object under the showcase prefix as an attachment named for its key", async () => {
    const bucket = fakeR2();
    await bucket.put("showcase/r2-object.txt", BODY, { httpMetadata: { contentType: "text/plain; charset=utf-8" } });

    const served = await serveStoredObject(contextOver(bucket, LINK_BASE), "r2-object.txt");

    if (!served.ok) throw new Error("serveStoredObject failed");
    expect(served.data.status).toBe(200);
    expect(served.data.headers.get("content-disposition")).toBe(`attachment; filename="r2-object.txt"; filename*=UTF-8''r2-object.txt`);
    expect(await served.data.text()).toBe(BODY);
  });
});
