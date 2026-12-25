/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import type { ContactSubmission } from "../model/types";

export function EnquiryEmail({ submission }: { submission: ContactSubmission }) {
  const lines = submission.message.split("\n");
  return (
    <>
      <p>
        <strong>Name:</strong> {submission.name}
      </p>
      <p>
        <strong>Email:</strong> {submission.email}
      </p>
      {submission.phone ? (
        <p>
          <strong>Phone:</strong> {submission.phone}
        </p>
      ) : null}
      <p>
        <strong>Message:</strong>
      </p>
      <p>{lines.map((line, i) => (i === 0 ? line : [<br />, line]))}</p>
    </>
  );
}
