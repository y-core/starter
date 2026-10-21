/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { attrsOf, elementOf, innerOf, render, tagOf } from "@y-core/forge/testing";

import { content } from "../../../src/uploads/model/uploads.content";
import { UploadPage } from "../../../src/uploads/views/upload-page";

const TOKEN = "csrf-token-fixture";
const SITE_KEY = "1x00000000000000000000AA";

const page = (turnstileSiteKey = SITE_KEY) => render(<UploadPage content={content} data={{ csrfToken: TOKEN, turnstileSiteKey }} />);

describe("UploadPage — the form", () => {
  it("posts multipart to /api/uploads over htmx, swapping into the result region", async () => {
    expect(attrsOf(await page(), 'data-slot="form"')).toEqual({
      "data-slot": "form",
      method: "post",
      "hx-headers": `{&quot;X-CSRF-Token&quot;:&quot;${TOKEN}&quot;}`,
      "data-ref": "upload-form",
      "hx-post": "/api/uploads",
      "hx-target": "#upload-result",
      "hx-swap": "innerHTML",
      enctype: "multipart/form-data",
    });
  });

  it("carries the CSRF token as a hidden field too, for a submission without htmx's header", async () => {
    expect(tagOf(await page(), 'name="_csrf"')).toBe(`<input data-slot="form-csrf" type="hidden" name="_csrf" value="${TOKEN}">`);
  });

  it("offers one required file input accepting exactly the five allowed types, in order", async () => {
    expect(attrsOf(await page(), 'type="file"')).toEqual({
      type: "file",
      "data-slot": "file-input",
      "data-size": "md",
      accept: "image/png,image/jpeg,image/webp,application/pdf,text/plain",
      required: "",
      id: "field-file",
      name: "file",
    });
  });

  it("labels the file input", async () => {
    const label = elementOf(await page(), "label", 'for="field-file"');

    expect(innerOf(label)).toBe("File");
  });

  it("renders the result region empty and outside the form, with no live region of its own", async () => {
    const html = await page();

    expect(elementOf(html, "div", 'id="upload-result"')).toBe('<div id="upload-result" class="mt-4"></div>');
    expect(elementOf(html, "form")).not.toContain('id="upload-result"');
  });
});

describe("UploadPage — the Turnstile widget", () => {
  it("renders the widget inside the form under the configured site key", async () => {
    const form = elementOf(await page(), "form");

    expect(attrsOf(form, 'data-slot="turnstile"')).toEqual({
      "data-slot": "turnstile",
      "data-scope": "turnstile",
      "data-ref": "turnstile",
      "data-sitekey": SITE_KEY,
      "data-size": "normal",
      "data-load": "eager",
    });
  });

  it("renders no widget when no site key is configured", async () => {
    expect(tagOf(await page(""), 'data-slot="turnstile"')).toBe("");
  });
});
