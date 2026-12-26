import { describe, expect, it } from "bun:test";

import { readAttributes, findElement, findTag, findElements, readInnerMarkup } from "@y-core/forge/testing";
import { FORM_MAX_BYTES_DEFAULT } from "@y-core/forge/testing/form";

import { createTestEnv } from "../../env";
import { createAdmittingLimiter, createSpentLimiter } from "../../limiter";
import { app } from "../app";
import { createShowcaseEnv } from "./env";

const minimumEnv = createShowcaseEnv();

const CALLER = { "CF-Connecting-IP": "203.0.113.1" };

const PAGE_URL = "https://example.com/showcase/markdown";
const PREVIEW_URL = "https://example.com/showcase/markdown/preview";
const TASKS_URL = "https://example.com/showcase/markdown/tasks";

const NOINDEX = '<meta name="robots" content="noindex">';

const URLENCODED = { "Content-Type": "application/x-www-form-urlencoded" };

const postTo = (url: string, body: BodyInit, headers: Record<string, string> = {}) =>
  app.request(url, { method: "POST", body, headers: { "Sec-Fetch-Site": "same-origin", ...CALLER, ...headers } }, minimumEnv);

const post = (body: BodyInit, headers: Record<string, string> = {}) => postTo(PREVIEW_URL, body, headers);

const postTasks = (body: BodyInit, headers: Record<string, string> = {}) => postTo(TASKS_URL, body, headers);

const form = (fields: Record<string, string | readonly string[]>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) for (const one of typeof value === "string" ? [value] : value) data.append(name, one);
  return data;
};

const answer = async (res: Response) => ({ status: res.status, body: await res.text() });

const TOO_LARGE = "The submitted form is too large. Please reduce its size and try again.";

const dangerBox = (announced: string, inner: string) =>
  `<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone-fg:var(--color-destructive-foreground)] [--tone-soft-border:var(--color-status-danger-border)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-text:var(--color-destructive-text)] [--tone:var(--color-destructive)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="${announced}">${inner}</div>`;

const refusal = (field: string) =>
  dangerBox(
    "Please correct the following fields.",
    `<p>Please correct the following fields.</p><ul class="mt-2 list-disc ps-5"><li>${field}</li></ul>`,
  );

const pagePreview = async () => findElement(await (await app.request(PAGE_URL, {}, minimumEnv)).text(), "div", 'id="show-markdown-preview"');

describe("the markdown page", () => {
  it("answers 200 inside this app's shell, titled Markdown and kept out of the index", async () => {
    const res = await app.request(PAGE_URL, {}, minimumEnv);
    const text = await res.text();

    expect(res.status).toBe(200);
    expect(findElement(text, "title")).toBe("<title>Markdown — Forge Studio</title>");
    expect(findElement(text, "meta", 'name="robots"')).toBe(NOINDEX);
    expect(readAttributes(text, 'id="primary-nav"')).toEqual({
      "data-slot": "navbar",
      id: "primary-nav",
      "data-navbar-drawer": "",
      "data-side": "top",
    });
  });

  it("opens the preview on the sample rendered, with a titled note callout", async () => {
    expect(findElement(await pagePreview(), "aside", 'class="callout callout-note"')).toBe(
      '<aside class="callout callout-note"><p class="callout-title">Callouts</p>\n<p>A blockquote that opens with a kind becomes an aside.</p>\n</aside>',
    );
  });

  it("resolves the sample's wiki link to the theme customizer route", async () => {
    expect(findElement(await pagePreview(), "a", 'href="/showcase/ui/theme"')).toBe(
      '<a href="/showcase/ui/theme" class="wiki-link">Theme customizer</a>',
    );
  });

  it("unwraps the sample's unresolved wiki link to text carrying no link", async () => {
    const paragraph = (await pagePreview()).match(/<p>Wiki links[\s\S]*?<\/p>/)?.[0];

    expect(paragraph).toBe(
      '<p>Wiki links resolve against the showcase: <a href="/showcase/ui/theme" class="wiki-link">Theme customizer</a>, <a href="/showcase/ui" class="wiki-link">the component catalog</a> and Nowhere.</p>',
    );
  });

  it("emits no live script element anywhere on the page, though the sample carries two", async () => {
    const html = await (await app.request(PAGE_URL, {}, minimumEnv)).text();
    expect(findElements(html, "script").filter((script) => readInnerMarkup(script).startsWith("alert"))).toEqual([]);
  });

  it("prints the sample's raw script as escaped text in the preview", async () => {
    expect(findElement(await pagePreview(), "aside", 'class="callout callout-warning"')).toBe(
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
    const res = await post(new URLSearchParams({ source: "[[Theme customizer|the theme]]" }).toString(), URLENCODED);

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

  it("answers an svg fence as sanitized inline svg", async () => {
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
    expect(await answer(res)).toEqual({ status: 413, body: dangerBox(TOO_LARGE, `<p>${TOO_LARGE}</p>`) });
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
    const res = await app.request(PREVIEW_URL, { method: "POST", body: form({ source: "a" }), headers: CALLER }, minimumEnv);
    expect(await answer(res)).toEqual({ status: 403, body: "Forbidden" });
  });

  it("answers 503 to a post carrying no CF-Connecting-IP, since the limiter has no caller to key on", async () => {
    const res = await app.request(
      PREVIEW_URL,
      { method: "POST", body: form({ source: "a" }), headers: { "Sec-Fetch-Site": "same-origin" } },
      minimumEnv,
    );
    expect(await answer(res)).toEqual({ status: 503, body: "Service Unavailable" });
  });

  it("refuses a post the limiter has no budget for with 429", async () => {
    const env = createTestEnv({
      ...minimumEnv,
      SHOWCASE_RATE_LIMITER: await createSpentLimiter(`${CALLER["CF-Connecting-IP"]}:${new URL(PREVIEW_URL).pathname}`),
    });
    const res = await app.request(
      PREVIEW_URL,
      { method: "POST", body: form({ source: "a" }), headers: { "Sec-Fetch-Site": "same-origin", ...CALLER } },
      env,
    );
    expect(res.status).toBe(429);
  });

  it("spends the showcase limiter under <ip>:<route pattern>, never RATE_LIMITER", async () => {
    const showcase = createAdmittingLimiter();
    const shared = createAdmittingLimiter();
    const env = createTestEnv({ ...minimumEnv, SHOWCASE_RATE_LIMITER: showcase, RATE_LIMITER: shared });

    const res = await app.request(
      PREVIEW_URL,
      { method: "POST", body: form({ source: "a" }), headers: { "Sec-Fetch-Site": "same-origin", ...CALLER } },
      env,
    );

    expect([res.status, showcase.keys, shared.keys]).toEqual([200, ["203.0.113.1:/showcase/markdown/preview"], []]);
  });

  it("answers 503 when SHOWCASE_RATE_LIMITER is absent, though the shared RATE_LIMITER is bound", async () => {
    const { SHOWCASE_RATE_LIMITER: _absent, ...rest } = minimumEnv;
    const env = createTestEnv({ ...rest, RATE_LIMITER: createAdmittingLimiter() });

    const res = await app.request(
      PREVIEW_URL,
      { method: "POST", body: form({ source: "a" }), headers: { "Sec-Fetch-Site": "same-origin", ...CALLER } },
      env,
    );

    expect(await answer(res)).toEqual({ status: 503, body: "Service Unavailable" });
  });

  it("renders a post carrying no CSRF token, since a preview changes no state", async () => {
    const res = await post(form({ source: "a" }));
    expect(await answer(res)).toEqual({ status: 200, body: "<p>a</p>" });
  });
});

describe("the markdown task action", () => {
  it("answers the source with the posted box ticked and every other unticked, and the new tally", async () => {
    const res = await postTasks(form({ source: "- [x] a\n- [ ] b\n- [ ] c", task: ["2", "3"] }));
    const body = await res.text();

    expect([res.status, findTag(body, 'name="source"'), findElement(body, "p", 'class="text-sm text-muted-foreground"')]).toEqual([
      200,
      '<input type="hidden" name="source" value="- [ ] a\n- [x] b\n- [x] c">',
      '<p class="text-sm text-muted-foreground">2 of 3 done</p>',
    ]);
  });

  it("answers a post naming no box with every box unticked", async () => {
    const res = await postTasks(new URLSearchParams({ source: "- [x] a" }).toString(), URLENCODED);
    const body = await res.text();

    expect([res.status, findTag(body, 'name="source"')]).toEqual([200, '<input type="hidden" name="source" value="- [ ] a">']);
  });

  it("refuses a line holding no box with 409, naming the line and keeping the posted source", async () => {
    const res = await postTasks(form({ source: "- [ ] a\n\ntext", task: "3" }));
    const body = await res.text();

    expect([res.status, body.match(/No task box on line [^<]*/)?.[0], findTag(body, 'name="source"')]).toEqual([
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
    expect(await answer(res)).toEqual({ status: 413, body: dangerBox(TOO_LARGE, `<p>${TOO_LARGE}</p>`) });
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
    const res = await app.request(TASKS_URL, { method: "POST", body: form({ source: "a" }), headers: CALLER }, minimumEnv);
    expect(await answer(res)).toEqual({ status: 403, body: "Forbidden" });
  });

  it("answers 503 to a post carrying no CF-Connecting-IP, since the limiter has no caller to key on", async () => {
    const res = await app.request(
      TASKS_URL,
      { method: "POST", body: form({ source: "a" }), headers: { "Sec-Fetch-Site": "same-origin" } },
      minimumEnv,
    );
    expect(await answer(res)).toEqual({ status: 503, body: "Service Unavailable" });
  });

  it("answers a post carrying no CSRF token, since ticking a box stores nothing", async () => {
    const res = await postTasks(form({ source: "- [ ] a", task: "1" }));
    expect([res.status, findTag(await res.text(), 'name="source"')]).toEqual([200, '<input type="hidden" name="source" value="- [x] a">']);
  });
});
