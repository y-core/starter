import type { Result } from "@y-core/forge/result";

/** The outcome of an email send — the error is a code, never a provider message. @public */
export type EmailResult = Result<void, string>;
