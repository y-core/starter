import { announce } from "@y-core/forge/ui/client";

/** The channel the upload form's outcome is spoken on, its own so it never cancels one of forge's. */
export const UPLOAD_RESULT_CHANNEL = "upload-result";

document.addEventListener("htmx:after:swap", (event) => {
  const form = event.target instanceof Element ? event.target.closest("[data-ref='upload-form']") : null;
  if (form === null) return;
  const result = form.ownerDocument.getElementById("upload-result");
  announce(result?.textContent?.trim() ?? "", { channel: UPLOAD_RESULT_CHANNEL, repeat: true, within: form });
});
