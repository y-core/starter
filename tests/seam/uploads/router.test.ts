import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { TURNSTILE_FIELD_DEFAULT } from "@y-core/forge/form";
import { attrOf, attrsOf, elementOf, fakeR2, innerOf } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { app } from "../../../src/worker";
import { CONFIG_ENV } from "../../env";
import { createTestBindings } from "../bindings";

const SITE_ORIGIN = "https://example.com";

const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function envWith(overrides: Record<string, unknown> = {}): AppEnv {
  return {
    ASSETS: { fetch: async () => new Response("", { status: 200 }) },
    SITE_ORIGIN,
    ...CONFIG_ENV,
    ...createTestBindings(),
    RATE_LIMITER: { limit: async () => ({ success: true }) },
    ...overrides,
  } as unknown as AppEnv;
}

let savedFetch: typeof globalThis.fetch;

beforeAll(() => {
  savedFetch = globalThis.fetch;
  globalThis.fetch = async (url, ...args) => {
    if (url.toString() === TURNSTILE_URL) return new Response(JSON.stringify({ success: true, hostname: "localhost" }));
    return savedFetch(url, ...args);
  };
});

afterAll(() => {
  globalThis.fetch = savedFetch;
});

async function pageHtml(path = "/uploads"): Promise<string> {
  return (await app.request(path, {}, envWith())).text();
}

/** Every `<a>` in `html`, with its attributes and label. */
function anchors(html: string): { attrs: Record<string, string>; label: string }[] {
  return [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map((match) => ({ attrs: attrsOf(match[0]), label: innerOf(match[0]) }));
}

describe("GET /uploads", () => {
  it("answers 200", async () => {
    const response = await app.request("/uploads", {}, envWith());

    expect(response.status).toBe(200);
  });

  it("renders the upload form posting multipart to /api/uploads", async () => {
    const html = await pageHtml();

    expect(attrOf(html, "hx-post", 'data-ref="upload-form"')).toBe("/api/uploads");
    expect(attrOf(html, "enctype", 'data-ref="upload-form"')).toBe("multipart/form-data");
    expect(attrOf(html, "hx-target", 'data-ref="upload-form"')).toBe("#upload-result");
  });

  it("offers a file input accepting exactly the five allowed types, in order", async () => {
    expect(attrOf(await pageHtml(), "accept", 'type="file"')).toBe("image/png,image/jpeg,image/webp,application/pdf,text/plain");
  });

  it("renders a CSRF hidden field holding a token the upload route accepts", async () => {
    const html = await pageHtml();
    const token = attrOf(html, "value", 'name="_csrf"');
    const form = new FormData();
    form.set("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "photo.png", { type: "image/png" }));
    form.set(TURNSTILE_FIELD_DEFAULT, "test-token");
    form.set("_csrf", token);

    const response = await app.request(
      "/api/uploads",
      { method: "POST", headers: { "HX-Request": "true", Origin: SITE_ORIGIN, "CF-Connecting-IP": "203.0.113.11" }, body: form },
      envWith({ UPLOADS: fakeR2() }),
    );

    expect(token).not.toBe("");
    expect(response.status).toBe(200);
  });

  it("is never cached", async () => {
    const response = await app.request("/uploads", {}, envWith());

    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("the uploads slice's links", () => {
  it("puts one Uploads link to /uploads in the bar", async () => {
    const bar = anchors(await pageHtml("/")).filter((link) => link.attrs["data-slot"] === "navbar-link" && link.attrs.href === "/uploads");

    expect(bar.map((link) => link.label)).toEqual(["Uploads"]);
  });

  it("adds no link to the footer", async () => {
    const footer = elementOf(await pageHtml("/"), "footer");

    expect(footer).not.toBe("");
    expect(anchors(footer).filter((link) => link.attrs.href === "/uploads" || link.label === "Uploads")).toEqual([]);
  });
});
