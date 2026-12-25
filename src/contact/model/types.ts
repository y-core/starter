import type { v } from "@y-core/forge/validation";

import type { content } from "./contact.content";
import type { ContactSchema } from "./schema";

export type ContactSubmission = v.InferOutput<typeof ContactSchema>;

export type ContactContent = typeof content;
