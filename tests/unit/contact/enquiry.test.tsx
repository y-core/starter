/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { describe, expect, it } from "bun:test";

import { markSafeHtml } from "@y-core/forge/html";
import { renderToString } from "@y-core/forge/render/jsx";

import { composeEnquiry } from "../../../src/contact/services/enquiry";
import { EnquiryEmail } from "../../../src/contact/views/enquiry";

const VALID_SUBMISSION = {
  name: "Jane Example",
  email: "jane@example.com",
  phone: "+1 555 012 3456",
  message: "I need help building a digital product.",
};

const VALID_HTML =
  "<p><strong>Name:</strong> Jane Example</p>" +
  "<p><strong>Email:</strong> jane@example.com</p>" +
  "<p><strong>Phone:</strong> +1 555 012 3456</p>" +
  "<p><strong>Message:</strong></p><p>I need help building a digital product.</p>";

async function htmlOf(submission: typeof VALID_SUBMISSION): Promise<string> {
  return String(await renderToString(<EnquiryEmail submission={submission} />));
}

describe("EnquiryEmail", () => {
  it("renders every field of a complete submission, each under its label", async () => {
    expect(await htmlOf(VALID_SUBMISSION)).toBe(VALID_HTML);
  });

  it("omits the phone paragraph when phone is empty", async () => {
    expect(await htmlOf({ ...VALID_SUBMISSION, phone: "" })).toBe(
      "<p><strong>Name:</strong> Jane Example</p>" +
        "<p><strong>Email:</strong> jane@example.com</p>" +
        "<p><strong>Message:</strong></p><p>I need help building a digital product.</p>",
    );
  });

  it("escapes markup in every field it renders", async () => {
    const hostile = { name: "<script>x</script>", email: 'a"@b.example', phone: "<img onerror=x>", message: "<b>one</b>\n'two' & 3" };
    expect(await htmlOf(hostile)).toBe(
      "<p><strong>Name:</strong> &lt;script&gt;x&lt;/script&gt;</p>" +
        "<p><strong>Email:</strong> a&quot;@b.example</p>" +
        "<p><strong>Phone:</strong> &lt;img onerror=x&gt;</p>" +
        "<p><strong>Message:</strong></p><p>&lt;b&gt;one&lt;/b&gt;<br>&#39;two&#39; &amp; 3</p>",
    );
  });
});

describe("composeEnquiry", () => {
  it("composes the message to the recipient around the rendered body, naming the enquirer and replying to them", () => {
    expect(composeEnquiry(VALID_SUBMISSION, markSafeHtml("<p>body</p>"), "to@example.com")).toEqual({
      to: ["to@example.com"],
      subject: "Enquiry from Jane Example",
      html: "<p>body</p>",
      replyTo: { email: "jane@example.com", name: "Jane Example" },
    });
  });
});
