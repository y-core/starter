/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { createFragmentResponse } from "@y-core/forge/http";
import { requestLog } from "@y-core/forge/logging";
import { renderError, renderSuccess } from "@y-core/forge/render/htmx";
import { renderToString } from "@y-core/forge/render/jsx";

import { defineAction } from "../../app/handlers";
import { mailChannelsMailer } from "../../email/services/mail";
import type { Mailer } from "../../email/services/mail";
import { CONTACT_TURNSTILE_ACTION, ContactSchema } from "../model/schema";
import { contactRouteMap } from "../routes";
import { composeEnquiry } from "../services/enquiry";
import { EnquiryEmail } from "../views/enquiry";

const SUCCESS_MESSAGE = "Thanks. We'll review your note and get back to you soon.";
const FAILURE_MESSAGE = "Something went wrong. Please try again or contact us directly.";
/** Builds the contact submission over `mailer`, its `handle` reached only through a passing parse. */
export function createContactAction(mailer: Mailer = mailChannelsMailer) {
  return defineAction(contactRouteMap.submit, {
    schema: ContactSchema,
    turnstile: { action: CONTACT_TURNSTILE_ACTION },
    handle: async (data, c, config) => {
      const log = requestLog.get(c);
      const enquiry = composeEnquiry(data, await renderToString(<EnquiryEmail submission={data} />), config.email.to);
      // The transport writes the one `mail.send.failed` record for a failure, so none is added here.
      const sent = await mailer(config, log).send(enquiry, { signal: c.request.signal });
      if (!sent.ok) return createFragmentResponse(renderError(FAILURE_MESSAGE), sent.error.failure === "unavailable" ? 503 : 500);
      log.info("Contact form submitted");
      return createFragmentResponse(renderSuccess(SUCCESS_MESSAGE));
    },
  });
}

/** The contact submission, mailed through MailChannels. */
export const contactAction = createContactAction();
