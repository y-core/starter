import { announce } from "@y-core/forge/ui/client";

/** The channel the contact form's outcome is spoken on, its own so it never cancels one of forge's. */
export const CONTACT_RESULT_CHANNEL = "contact-result";

// A field error is announced by forge on its own channel; the outcome fragment has no hook there.
document.addEventListener("htmx:after:swap", (event) => {
  const form = event.target instanceof Element ? event.target.closest("[data-ref='contact-form']") : null;
  if (form === null) return;
  const result = form.ownerDocument.getElementById("contact-result");
  announce(result?.textContent?.trim() ?? "", { channel: CONTACT_RESULT_CHANNEL, repeat: true, within: form });
});
