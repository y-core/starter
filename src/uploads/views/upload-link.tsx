/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { Alert, Link } from "@y-core/forge/ui/core";

/** What the upload result renders: the signed link, the name it downloads as, and its lifetime. @public */
export interface UploadLinkProps {
  href: string;
  name: string;
  minutes: number;
}

/** The success fragment an upload answers, linking to the stored file's download. @public */
export function UploadLink({ href, name, minutes }: UploadLinkProps) {
  return (
    <Alert tone='success' data-success={true}>
      <p>
        <Link href={href} download={true}>
          {name}
        </Link>{" "}
        is ready; this link expires in {minutes} minutes.
      </p>
    </Alert>
  );
}
