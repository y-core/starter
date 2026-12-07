/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { createFragmentResponse } from "@y-core/forge/http";
import { requestLog } from "@y-core/forge/logging";
import { renderError, renderSuccess } from "@y-core/forge/render/htmx";
import { renderToString } from "@y-core/forge/render/jsx";

import { defineAction } from "../../app/handlers";
import { sendEmail } from "../../email/mod";
import { CONTACT_TURNSTILE_ACTION, ContactSchema } from "../model/schema";
import { contactRouteMap } from "../routes";
import { composeEnquiry } from "../services/enquiry";
import { EnquiryEmail } from "../views/enquiry";

const SUCCESS_MESSAGE = "Thanks. We'll review your note and get back to you soon.";

/** The contact submission, whose `handle` the pipeline reaches only through a passing parse. */
export const contactAction = defineAction(contactRouteMap.submit, {
  schema: ContactSchema,
  turnstile: { action: CONTACT_TURNSTILE_ACTION },
  handle: async (data, c, config) => {
    const log = requestLog.get(c);
    const enquiry = composeEnquiry(data, await renderToString(<EnquiryEmail submission={data} />));
    const sent = await sendEmail(enquiry, config.email, log);
    // No second record here: `sendEmail` logs each failure with the status or the thrown
    // value, and its error code is derived from those — a line carrying it would say strictly less.
    if (!sent.ok) return createFragmentResponse(renderError("Something went wrong. Please try again or contact us directly."), 500);
    log.info("Contact form submitted");
    return createFragmentResponse(renderSuccess(SUCCESS_MESSAGE));
  },
});
