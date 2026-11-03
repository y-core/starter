import { describe, expect, it } from "bun:test";

import { elementOf, fakeD1, fakeKV, tagOf } from "@y-core/forge/testing";
import { FORM_MAX_BYTES_DEFAULT } from "@y-core/forge/testing/form";

import type { AppEnv } from "../../../src/app/types";
import { app } from "../../../src/worker";
import { CONFIG_ENV } from "../../env";

const MINIMUM_ENV = {
  ASSETS: { fetch: async () => new Response("", { status: 200 }) },
  SITE_ORIGIN: "https://example.com",
  ...CONFIG_ENV,
  AUTH_KV: fakeKV(),
  DB: fakeD1(),
} as unknown as AppEnv;

const PAGE_URL = "https://example.com/showcase/markdown";
const PREVIEW_URL = "https://example.com/showcase/markdown/preview";
const TASKS_URL = "https://example.com/showcase/markdown/tasks";

const NOINDEX = '<meta name="robots" content="noindex">';

const URLENCODED = { "Content-Type": "application/x-www-form-urlencoded" };

const postTo = (url: string, body: BodyInit, headers: Record<string, string> = {}) =>
  app.request(url, { method: "POST", body, headers: { "Sec-Fetch-Site": "same-origin", ...headers } }, MINIMUM_ENV);

const post = (body: BodyInit, headers: Record<string, string> = {}) => postTo(PREVIEW_URL, body, headers);

const postTasks = (body: BodyInit, headers: Record<string, string> = {}) => postTo(TASKS_URL, body, headers);

const form = (fields: Record<string, string | readonly string[]>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) for (const one of typeof value === "string" ? [value] : value) data.append(name, one);
  return data;
};

const answer = async (res: Response) => ({ status: res.status, body: await res.text() });

const dangerBox = (inner: string) =>
  `<div class="rounded-2xl border border-status-danger-border bg-status-danger-subtle px-4 py-3 text-sm text-status-danger-subtle-foreground">${inner}</div>`;

/** The whole refusal body forge's pipeline renders for a declined submission: one `<li>` naming the failing field and nothing else. */
const refusal = (field: string) => dangerBox(`<p>Please correct the following fields.</p><ul class="mt-2 list-disc ps-5"><li>${field}</li></ul>`);

const pagePreview = async () => elementOf(await (await app.request(PAGE_URL, {}, MINIMUM_ENV)).text(), "div", 'id="show-markdown-preview"');

describe("the markdown page", () => {
  it("answers 200 inside this app's shell, titled Markdown and kept out of the index", async () => {
    const res = await app.request(PAGE_URL, {}, MINIMUM_ENV);
    const text = await res.text();

    expect(res.status).toBe(200);
    expect(elementOf(text, "title")).toBe("<title>Markdown — Forge Studio</title>");
    expect(elementOf(text, "meta", 'name="robots"')).toBe(NOINDEX);
    expect(tagOf(text, 'id="primary-nav"')).not.toBe("");
  });

  it("opens the preview on the sample rendered, with a titled note callout", async () => {
    expect(elementOf(await pagePreview(), "aside", 'class="callout callout-note"')).toBe(
      '<aside class="callout callout-note"><p class="callout-title">Callouts</p>\n<p>A blockquote that opens with a kind becomes an aside.</p>\n</aside>',
    );
  });

  it("resolves the sample's wiki link to the theme customiser route", async () => {
    expect(elementOf(await pagePreview(), "a", 'href="/showcase/ui/theme"')).toBe(
      '<a href="/showcase/ui/theme" class="wiki-link">Theme customiser</a>',
    );
  });

  it("unwraps the sample's unresolved wiki link to text carrying no link", async () => {
    const paragraph = (await pagePreview()).match(/<p>Wiki links[\s\S]*?<\/p>/)?.[0];

    expect(paragraph).toBe(
      '<p>Wiki links resolve against the showcase: <a href="/showcase/ui/theme" class="wiki-link">Theme customiser</a>, <a href="/showcase/ui" class="wiki-link">the component catalog</a> and Nowhere.</p>',
    );
  });

  it("emits no live script element anywhere on the page, though the sample carries two", async () => {
    expect(await (await app.request(PAGE_URL, {}, MINIMUM_ENV)).text()).not.toContain("<script>alert");
  });

  it("prints the sample's raw script as escaped text in the preview", async () => {
    expect(elementOf(await pagePreview(), "aside", 'class="callout callout-warning"')).toBe(
      '<aside class="callout callout-warning"><p class="callout-title">Raw HTML stays text</p>\n<p>&#x3C;script>alert(1)&#x3C;/script> is shown, never run.</p>\n</aside>',
    );
  });
});

describe("the markdown preview action", () => {
  it("answers a multipart callout with the rendered fragment", async () => {
    const res = await post(form({ source: "> [!NOTE] Heads up\n> Body text." }));

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(await res.text()).toBe('<aside class="callout callout-note"><p class="callout-title">Heads up</p>\n<p>Body text.</p>\n</aside>');
  });

  it("answers a urlencoded wiki link resolved against this app's showcase routes", async () => {
    const res = await post(new URLSearchParams({ source: "[[Theme customiser|the theme]]" }).toString(), URLENCODED);

    expect(await answer(res)).toEqual({ status: 200, body: '<p><a href="/showcase/ui/theme" class="wiki-link">the theme</a></p>' });
  });

  it("answers [[constructor]] as an unresolved wiki link, never a property inherited from Object.prototype", async () => {
    const res = await post(new URLSearchParams({ source: "[[constructor]]" }).toString(), URLENCODED);

    expect(await answer(res)).toEqual({ status: 200, body: "<p>constructor</p>" });
  });

  it("answers [[__proto__]] as an unresolved wiki link, never a property inherited from Object.prototype", async () => {
    const res = await post(new URLSearchParams({ source: "[[__proto__]]" }).toString(), URLENCODED);

    expect(await answer(res)).toEqual({ status: 200, body: "<p>__proto__</p>" });
  });

  it("answers [[toString]] as an unresolved wiki link, never a property inherited from Object.prototype", async () => {
    const res = await post(new URLSearchParams({ source: "[[toString]]" }).toString(), URLENCODED);

    expect(await answer(res)).toEqual({ status: 200, body: "<p>toString</p>" });
  });

  it("answers raw script and onerror payloads as escaped text", async () => {
    const res = await post(form({ source: '<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">' }));

    expect(await answer(res)).toEqual({
      status: 200,
      body: '<p>&#x3C;script>alert(1)&#x3C;/script></p>\n<p>&#x3C;img src=x onerror="alert(1)"></p>',
    });
  });

  it("answers an svg fence as sanitised inline svg", async () => {
    const source = '```svg\n<svg viewBox="0 0 10 10" onload="alert(1)"><script>alert(1)</script><circle cx="5" cy="5" r="4"/></svg>\n```';
    const res = await post(new URLSearchParams({ source }).toString(), URLENCODED);

    expect(await answer(res)).toEqual({ status: 200, body: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"></circle></svg>' });
  });

  it("accepts a source of exactly ten thousand characters", async () => {
    const res = await post(form({ source: "a".repeat(10000) }));
    expect(await answer(res)).toEqual({ status: 200, body: `<p>${"a".repeat(10000)}</p>` });
  });

  it("refuses a source of ten thousand and one characters with 422 naming the field", async () => {
    const res = await post(form({ source: "a".repeat(10001) }));
    expect(await answer(res)).toEqual({ status: 422, body: refusal("source") });
  });

  it("refuses a post with no source with 422 naming the field", async () => {
    const res = await post(new URLSearchParams({}).toString(), URLENCODED);
    expect(await answer(res)).toEqual({ status: 422, body: refusal("source") });
  });

  it("refuses an undeclared field with 422 naming it", async () => {
    const res = await post(form({ source: "a", extra: "b" }));
    expect(await answer(res)).toEqual({ status: 422, body: refusal("extra") });
  });

  it("refuses a body over the form cap with 413", async () => {
    const res = await post(`source=${"a".repeat(FORM_MAX_BYTES_DEFAULT)}`, URLENCODED);
    expect(await answer(res)).toEqual({
      status: 413,
      body: dangerBox("<p>The submitted form is too large. Please reduce its size and try again.</p>"),
    });
  });
});

describe("the markdown preview action's guards", () => {
  it("refuses a body that is not a form encoding with 415", async () => {
    const res = await post(JSON.stringify({ source: "a" }), { "Content-Type": "application/json" });
    expect(await answer(res)).toEqual({ status: 415, body: "Unsupported Media Type" });
  });

  it("refuses a cross-site post with 403", async () => {
    const res = await post(form({ source: "a" }), { "Sec-Fetch-Site": "cross-site" });
    expect(await answer(res)).toEqual({ status: 403, body: "Forbidden" });
  });

  it("refuses a same-site post with 403, since a sibling subdomain is not this origin", async () => {
    const res = await post(form({ source: "a" }), { "Sec-Fetch-Site": "same-site" });
    expect(await answer(res)).toEqual({ status: 403, body: "Forbidden" });
  });

  it("refuses a post carrying no Fetch Metadata with 403, failing closed", async () => {
    const res = await app.request(PREVIEW_URL, { method: "POST", body: form({ source: "a" }) }, MINIMUM_ENV);
    expect(await answer(res)).toEqual({ status: 403, body: "Forbidden" });
  });
});

describe("the markdown task action", () => {
  it("answers the source with the posted box ticked and every other unticked, and the new tally", async () => {
    const res = await postTasks(form({ source: "- [x] a\n- [ ] b\n- [ ] c", task: ["2", "3"] }));
    const body = await res.text();

    expect([res.status, tagOf(body, 'name="source"'), elementOf(body, "p", 'class="text-sm text-muted-foreground"')]).toEqual([
      200,
      '<input type="hidden" name="source" value="- [ ] a\n- [x] b\n- [x] c">',
      '<p class="text-sm text-muted-foreground">2 of 3 done</p>',
    ]);
  });

  it("answers a post naming no box with every box unticked", async () => {
    const res = await postTasks(new URLSearchParams({ source: "- [x] a" }).toString(), URLENCODED);
    const body = await res.text();

    expect([res.status, tagOf(body, 'name="source"')]).toEqual([200, '<input type="hidden" name="source" value="- [ ] a">']);
  });

  it("refuses a line holding no box with 409, naming the line and keeping the posted source", async () => {
    const res = await postTasks(form({ source: "- [ ] a\n\ntext", task: "3" }));
    const body = await res.text();

    expect([res.status, body.match(/No task box on line [^<]*/)?.[0], tagOf(body, 'name="source"')]).toEqual([
      409,
      "No task box on line 3.",
      '<input type="hidden" name="source" value="- [ ] a\n\ntext">',
    ]);
  });

  it("refuses a task value holding a non-digit with 422 naming the field", async () => {
    const res = await postTasks(form({ source: "- [ ] a", task: "x1" }));
    expect(await answer(res)).toEqual({ status: 422, body: refusal("task") });
  });

  it("refuses a source of ten thousand and one characters with 422 naming the field", async () => {
    const res = await postTasks(form({ source: "a".repeat(10001) }));
    expect(await answer(res)).toEqual({ status: 422, body: refusal("source") });
  });

  it("refuses an undeclared field with 422 naming it", async () => {
    const res = await postTasks(form({ source: "a", extra: "b" }));
    expect(await answer(res)).toEqual({ status: 422, body: refusal("extra") });
  });

  it("refuses a body over the form cap with 413", async () => {
    const res = await postTasks(`source=${"a".repeat(FORM_MAX_BYTES_DEFAULT)}`, URLENCODED);
    expect(await answer(res)).toEqual({
      status: 413,
      body: dangerBox("<p>The submitted form is too large. Please reduce its size and try again.</p>"),
    });
  });
});

describe("the markdown task action's guards", () => {
  it("refuses a body that is not a form encoding with 415", async () => {
    const res = await postTasks(JSON.stringify({ source: "a" }), { "Content-Type": "application/json" });
    expect(await answer(res)).toEqual({ status: 415, body: "Unsupported Media Type" });
  });

  it("refuses a cross-site post with 403", async () => {
    const res = await postTasks(form({ source: "a" }), { "Sec-Fetch-Site": "cross-site" });
    expect(await answer(res)).toEqual({ status: 403, body: "Forbidden" });
  });

  it("refuses a same-site post with 403, since a sibling subdomain is not this origin", async () => {
    const res = await postTasks(form({ source: "a" }), { "Sec-Fetch-Site": "same-site" });
    expect(await answer(res)).toEqual({ status: 403, body: "Forbidden" });
  });

  it("refuses a post carrying no Fetch Metadata with 403, failing closed", async () => {
    const res = await app.request(TASKS_URL, { method: "POST", body: form({ source: "a" }) }, MINIMUM_ENV);
    expect(await answer(res)).toEqual({ status: 403, body: "Forbidden" });
  });
});
