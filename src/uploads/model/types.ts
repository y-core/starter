import type { v } from "@y-core/forge/validation";

import type { UploadSchema } from "./schema";
import type { content } from "./uploads.content";

/** One parsed upload, as the object service receives it. @public */
export type UploadSubmission = v.InferOutput<typeof UploadSchema>;

/** What the upload page renders against: the per-request token and widget key. @public */
export interface UploadPageData {
  csrfToken: string;
  turnstileSiteKey: string;
}

/** The upload page's copy. @public */
export type UploadsContent = typeof content;
