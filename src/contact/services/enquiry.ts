import type { SafeHtml } from "@y-core/forge/html";
import type { MailMessage } from "@y-core/forge/services/mail";

import type { ContactSubmission } from "../model/types";

export function composeEnquiry(submission: ContactSubmission, body: SafeHtml, to: string): MailMessage {
  return { to: [to], subject: `Enquiry from ${submission.name}`, html: String(body), replyTo: { email: submission.email, name: submission.name } };
}
