import { v } from "@y-core/forge/validation";

/** The largest file an upload may carry, in bytes. */
export const UPLOAD_MAX_BYTES = 1024 * 1024;

/** The upload route's body cap: the file limit plus room for the multipart envelope and its other fields. */
export const UPLOAD_BODY_MAX_BYTES = UPLOAD_MAX_BYTES + 16 * 1024;

/** How long a signed download link stays valid, in seconds. */
export const UPLOAD_LINK_SECONDS = 900;

/** Each content type an upload may declare, paired with the extension its stored key ends in. */
export const UPLOAD_TYPES = [
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["application/pdf", "pdf"],
  ["text/plain", "txt"],
] as const;

/** The allowlist entry a declared content type names, compared on its essence alone, or `undefined`. */
export function findUploadType(declared: string): (typeof UPLOAD_TYPES)[number] | undefined {
  const essence = (declared.split(";", 1)[0] ?? "").trim().toLowerCase();
  return UPLOAD_TYPES.find(([type]) => type === essence);
}

/** The file input's `accept` list, in allowlist order. */
export const UPLOAD_ACCEPT = UPLOAD_TYPES.map(([type]) => type).join(",");

/** The upload form's shape: one file of an allowed type, between one byte and the size limit. */
export const UploadSchema = v.strictObject({
  file: v.pipe(
    v.file("Choose a file to upload."),
    v.check((file) => findUploadType(file.type) !== undefined, "Choose a PNG, JPEG, WebP, PDF or plain-text file."),
    v.minSize(1, "The file is empty."),
    v.maxSize(UPLOAD_MAX_BYTES, "The file must be 1 MB or smaller."),
  ),
});
