import { err, ok, type Result } from "@y-core/forge/result";
import type { ObjectStore } from "@y-core/forge/storage/r2";

import { findUploadType } from "../model/schema";
import type { UploadSubmission } from "../model/types";

/** Stores one upload under a server-generated key, answering that key. */
export async function saveUpload(store: ObjectStore, upload: UploadSubmission): Promise<Result<string>> {
  const allowed = findUploadType(upload.file.type);
  if (allowed === undefined) throw new Error(`saveUpload: "${upload.file.type}" is outside the upload allowlist.`);
  const [contentType, extension] = allowed;
  const key = `${crypto.randomUUID()}.${extension}`;
  // An `ArrayBuffer`, never the file's stream: R2 refuses a stream whose length it cannot know.
  const put = await store.put(key, await upload.file.arrayBuffer(), { contentType });
  return put.ok ? ok(key) : err(put.error);
}
