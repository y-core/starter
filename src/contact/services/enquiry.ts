import type { SafeHtml } from "@y-core/forge/html";

import type { EmailMessage } from "../../email/mod";
import type { ContactSubmission } from "../model/types";

/** Composes one enquiry as a message around its rendered body, with the visitor as the address a reply reaches. */
export function composeEnquiry(submission: ContactSubmission, body: SafeHtml): EmailMessage {
  return { subject: `Enquiry from ${submission.name}`, html: String(body), replyTo: { email: submission.email, name: submission.name } };
}
