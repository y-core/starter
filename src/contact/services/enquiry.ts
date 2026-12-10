import type { SafeHtml } from "@y-core/forge/html";
import type { MailMessage } from "@y-core/forge/services/mail";

import type { ContactSubmission } from "../model/types";

/** Composes one enquiry as a message to `to` around its rendered body, with the visitor as the address a reply reaches. */
export function composeEnquiry(submission: ContactSubmission, body: SafeHtml, to: string): MailMessage {
  return { to: [to], subject: `Enquiry from ${submission.name}`, html: String(body), replyTo: { email: submission.email, name: submission.name } };
}
