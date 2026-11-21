import { announce } from "@y-core/forge/ui/client";
import { ANNOUNCE_FAILURE_ATTR } from "@y-core/forge/ui/contracts";

/** The channel the contact form's outcome is spoken on, its own so it never cancels one of forge's. */
export const CONTACT_RESULT_CHANNEL = "contact-result";

// Forge speaks a failure banner, the 503 panel included, on its own channel; only the success
// fragment has no hook there (`UPGRADING.md` §9).
document.addEventListener("htmx:after:swap", (event) => {
  const form = event.target instanceof Element ? event.target.closest("[data-ref='contact-form']") : null;
  if (form === null) return;
  const result = form.ownerDocument.getElementById("contact-result");
  if (result === null || result.querySelector(`[${ANNOUNCE_FAILURE_ATTR}]`) !== null) return;
  announce(result.textContent?.trim() ?? "", { channel: CONTACT_RESULT_CHANNEL, repeat: true, within: form });
});
