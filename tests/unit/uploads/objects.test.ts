import { describe, expect, it } from "bun:test";

import { createObjectStore, r2Backend, type R2BucketLike } from "@y-core/forge/storage/r2";
import { fakeR2 } from "@y-core/forge/testing";

import { saveUpload } from "../../../src/uploads/services/objects";

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const EXTENSIONS: [type: string, extension: string][] = [
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["application/pdf", "pdf"],
  ["text/plain", "txt"],
];

function storeOver(bucket: R2BucketLike) {
  return createObjectStore(r2Backend(bucket));
}

function upload(type: string, name = "holiday.png", bytes: Uint8Array<ArrayBuffer> = PNG_SIGNATURE) {
  return { file: new File([bytes], name, { type }) };
}

describe("saveUpload", () => {
  for (const [type, extension] of EXTENSIONS) {
    it(`keys a ${type} upload as a random UUID ending in .${extension}`, async () => {
      const saved = await saveUpload(storeOver(fakeR2()), upload(type));

      expect(saved.ok).toBe(true);
      expect(saved.ok && saved.data).toMatch(new RegExp(`^${UUID}\\.${extension}$`));
    });
  }

  it("stores the bytes under the key it answers, with the declared content type", async () => {
    const bucket = fakeR2();

    const saved = await saveUpload(storeOver(bucket), upload("image/png"));
    const key = saved.ok ? saved.data : "";
    const stored = await bucket.get(key);

    expect(new Uint8Array((await stored?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(PNG_SIGNATURE);
    expect(stored?.httpMetadata?.contentType).toBe("image/png");
  });

  it("stores the allowlisted type itself, dropping a parameter and capitals the client declared", async () => {
    const bucket = fakeR2();

    const saved = await saveUpload(storeOver(bucket), upload("Text/Plain; charset=utf-8", "notes.txt"));
    const stored = await bucket.get(saved.ok ? saved.data : "");

    expect(saved.ok && saved.data).toMatch(new RegExp(`^${UUID}\\.txt$`));
    expect(stored?.httpMetadata?.contentType).toBe("text/plain");
  });

  it("puts no part of the submitted filename into the key", async () => {
    const saved = await saveUpload(storeOver(fakeR2()), upload("image/png", "../../etc/passwd.png"));

    expect(saved.ok && saved.data).toMatch(new RegExp(`^${UUID}\\.png$`));
  });

  it("answers a different key for each of two uploads of the same file", async () => {
    const store = storeOver(fakeR2());

    const first = await saveUpload(store, upload("image/png"));
    const second = await saveUpload(store, upload("image/png"));

    expect(first.ok && second.ok && first.data !== second.data).toBe(true);
  });

  it("throws on a content type outside the allowlist rather than inventing an extension", async () => {
    await expect(saveUpload(storeOver(fakeR2()), upload("image/gif"))).rejects.toThrow();
  });

  it("answers the bucket's failure when the put is refused", async () => {
    const outage = new Error("bucket unavailable");
    const bucket: R2BucketLike = {
      ...fakeR2(),
      put: async () => {
        throw outage;
      },
    };

    const saved = await saveUpload(storeOver(bucket), upload("image/png"));

    expect(saved).toEqual({ ok: false, error: outage });
  });
});
