import { createObjectStore, type ObjectStore, r2Backend, type R2BucketLike } from "@y-core/forge/storage/r2";

/** Creates the object store every upload is written to and served from, under the `uploads` prefix. */
export function createUploadStore(bucket: R2BucketLike): ObjectStore {
  return createObjectStore(r2Backend(bucket), { prefix: "uploads" });
}
