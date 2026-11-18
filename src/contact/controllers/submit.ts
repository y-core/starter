import { fragmentResponse } from "@y-core/forge/http";
import { requestLog } from "@y-core/forge/logging";
import { renderError, renderSuccess } from "@y-core/forge/render/htmx";
import { createMiddleware } from "@y-core/forge/router";
import { rateLimit, requireFormContentType } from "@y-core/forge/security";

import { defineAction } from "../../app/handlers";
import type { AppEnv } from "../../app/types";
import { rateLimitPolicy } from "../../rate-limit/mod";
import { csrfVerifyGuard, htmxOnlyGuard, originGuard } from "../app/middleware";
import { ContactSchema } from "../model/schema";
import { contactRouteMap } from "../routes";
import { sendEnquiry } from "../services/enquiry";

const SUCCESS_MESSAGE = "Thanks. We'll review your note and get back to you soon.";

/** The contact submission, whose `handle` the pipeline reaches only through a passing parse. */
export const contactAction = defineAction(contactRouteMap.submit, {
  schema: ContactSchema,
  turnstile: {},
  handle: async (data, c, config) => {
    const log = requestLog.get(c);
    const sent = await sendEnquiry(data, config.email, log);
    // No second record here: `sendEmail` logs each failure with the status or the thrown
    // value, and `reason` is derived from those — a line carrying it would say strictly less.
    if (!sent.ok) return fragmentResponse(renderError("Something went wrong. Please try again or contact us directly."), 500);
    log.info("Contact form submitted");
    return fragmentResponse(renderSuccess(SUCCESS_MESSAGE));
  },
});

/** The contact route, behind the envelope-only transport guards `BOUNDARIES.md` §2c orders. */
export function createContactController() {
  return {
    middleware: createMiddleware(requireFormContentType(), htmxOnlyGuard, originGuard, rateLimit<AppEnv>(rateLimitPolicy), csrfVerifyGuard),
    handler: contactAction,
  };
}
