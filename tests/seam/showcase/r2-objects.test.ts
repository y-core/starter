import { afterEach, beforeEach, describe, expect, it, setSystemTime } from "bun:test";

import { CSRF_FIELD_DEFAULT } from "@y-core/forge/form";
import type { R2BucketLike } from "@y-core/forge/storage/r2";
import { readAttribute, readAttributes, findElement, findElements, createFakeR2, readInnerMarkup, issueTestCsrfToken } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { APP_KEY } from "../../env";
import { app, createLoggedApp } from "../app";
import { createShowcaseEnv } from "./env";

const NOW = 1_795_348_800_000;
const PAGE_URL = "https://example.com/showcase/platform/r2";
const WRITE_URL = "https://example.com/showcase/platform/r2/write";
const ERROR_HEADING = '<h1 class="mb-4 text-xl font-semibold">Something went wrong</h1>';
const BODY = "Written by the forge showcase at 2026-11-22T12:00:00.000Z.\n";

const CALLER = { "CF-Connecting-IP": "203.0.113.1" };

const FORM_POST = { "Content-Type": "application/x-www-form-urlencoded", "Sec-Fetch-Site": "same-origin" };

const writeToken = () => issueTestCsrfToken(APP_KEY, new URL(WRITE_URL).pathname);

async function write(env: AppEnv, headers: Record<string, string> = {}, to = app): Promise<Response> {
  return to.request(
    WRITE_URL,
    { method: "POST", body: "", headers: { ...FORM_POST, ...CALLER, "X-CSRF-Token": await writeToken(), ...headers } },
    env,
  );
}

async function storedKeys(bucket: R2BucketLike): Promise<string[]> {
  return (await bucket.list()).objects.map((object) => object.key);
}

const alertTitleOf = (main: string) => readInnerMarkup(findElement(main, "div", 'data-slot="alert-title"'));

const termsOf = (html: string) => {
  const terms = findElements(html, "dt").map(readInnerMarkup);
  const values = findElements(html, "dd").map(readInnerMarkup);
  return Array.from({ length: Math.max(terms.length, values.length) }, (_, at) => [terms[at], values[at]] as const);
};

const factsOf = (main: string) => termsOf(findElement(main, "section", 'id="r2-object"'));

const downloadHrefOf = (main: string) => /href="(https:\/\/example\.com\/showcase\/platform\/r2\/download\?[^"]*)"/.exec(main)?.[1];

async function linkFromPage(env: AppEnv): Promise<URL> {
  if ((await write(env)).status !== 303) throw new Error("R2 objects fixture: the write route did not redirect");
  const res = await app.request(PAGE_URL, {}, env);
  if (res.status !== 200) throw new Error(`R2 objects fixture: the page answered ${res.status}`);
  return new URL((downloadHrefOf(findElement(await res.text(), "main")) ?? "").replaceAll("&amp;", "&"));
}

function download(link: URL, env: AppEnv, init: RequestInit = {}): Promise<Response> {
  return app.request(link.toString(), init, env);
}

beforeEach(() => {
  setSystemTime(new Date(NOW));
});

afterEach(() => {
  setSystemTime();
});

describe("GET /showcase/platform/r2", () => {
  it("says there is no object yet, and writes none", async () => {
    const bucket = createFakeR2();

    const res = await app.request(PAGE_URL, {}, createShowcaseEnv({ SHOWCASE_BUCKET: bucket }));

    expect(res.status).toBe(200);
    const main = findElement(await res.text(), "main");
    expect([readAttributes(main, 'data-slot="alert"'), alertTitleOf(main)]).toEqual([
      { "data-slot": "alert", "data-tone": "info", "data-appearance": "soft" },
      "No object yet",
    ]);
    expect(factsOf(main)).toEqual([]);
    expect(downloadHrefOf(main)).toBeUndefined();
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("shows the written object's facts and a signed link to it", async () => {
    const env = createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() });
    await write(env);

    const main = findElement(await (await app.request(PAGE_URL, {}, env)).text(), "main");

    expect(findElement(main, "div", 'data-slot="alert"')).toBe("");
    expect(factsOf(main)).toEqual([
      ["Key", "r2-object.txt"],
      ["Size", "59 bytes"],
      ["Link expires at", "2026-11-22T12:15:00.000Z"],
    ]);
  });
});

describe("POST /showcase/platform/r2/write", () => {
  it("writes the server-generated object and redirects to the page", async () => {
    const bucket = createFakeR2();

    const res = await write(createShowcaseEnv({ SHOWCASE_BUCKET: bucket }));

    expect([res.status, res.headers.get("location")]).toEqual([303, "/showcase/platform/r2"]);
    expect(await storedKeys(bucket)).toEqual(["showcase/r2-object.txt"]);
    expect(await (await bucket.get("showcase/r2-object.txt"))?.text()).toBe(BODY);
  });

  it("refuses a cross-site post before writing anything", async () => {
    const bucket = createFakeR2();

    const res = await write(createShowcaseEnv({ SHOWCASE_BUCKET: bucket }), { "Sec-Fetch-Site": "cross-site" });

    expect(res.status).toBe(403);
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("refuses a token-less JSON body with 415, the shape check running before the CSRF check", async () => {
    const bucket = createFakeR2();

    const res = await app.request(
      WRITE_URL,
      { method: "POST", body: "{}", headers: { ...FORM_POST, ...CALLER, "Content-Type": "application/json" } },
      createShowcaseEnv({ SHOWCASE_BUCKET: bucket }),
    );

    expect([res.status, await res.text(), await storedKeys(bucket)]).toEqual([415, "Unsupported Media Type", []]);
  });

  it("refuses a JSON body with 415 though its token, origin and caller are valid, writing nothing", async () => {
    const bucket = createFakeR2();

    const res = await app.request(
      WRITE_URL,
      { method: "POST", body: "{}", headers: { ...FORM_POST, ...CALLER, "X-CSRF-Token": await writeToken(), "Content-Type": "application/json" } },
      createShowcaseEnv({ SHOWCASE_BUCKET: bucket }),
    );

    expect([res.status, await res.text()]).toEqual([415, "Unsupported Media Type"]);
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("answers 503 to a post carrying no CF-Connecting-IP, writing nothing", async () => {
    const bucket = createFakeR2();

    const res = await app.request(
      WRITE_URL,
      { method: "POST", body: "", headers: { ...FORM_POST, "X-CSRF-Token": await writeToken() } },
      createShowcaseEnv({ SHOWCASE_BUCKET: bucket }),
    );

    expect([res.status, await res.text()]).toEqual([503, "Service Unavailable"]);
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("refuses a post carrying no CSRF token with 403, writing nothing", async () => {
    const bucket = createFakeR2();

    const res = await app.request(
      WRITE_URL,
      { method: "POST", body: "", headers: { ...FORM_POST, ...CALLER } },
      createShowcaseEnv({ SHOWCASE_BUCKET: bucket }),
    );

    expect(res.status).toBe(403);
    expect(await storedKeys(bucket)).toEqual([]);
  });

  it("writes the object for the token the page's form carries, sent as the form field", async () => {
    const bucket = createFakeR2();
    const env = createShowcaseEnv({ SHOWCASE_BUCKET: bucket });
    const page = await (await app.request(PAGE_URL, {}, env)).text();
    const token = readAttribute(page, "value", `name="${CSRF_FIELD_DEFAULT}"`);

    const res = await app.request(
      WRITE_URL,
      { method: "POST", body: new URLSearchParams({ [CSRF_FIELD_DEFAULT]: token }).toString(), headers: { ...FORM_POST, ...CALLER } },
      env,
    );

    expect(res.status).toBe(303);
    expect(await storedKeys(bucket)).toEqual(["showcase/r2-object.txt"]);
  });
});

describe("GET /showcase/platform/r2/download — a verified link", () => {
  it("serves the object the page linked, as an attachment named for its key", async () => {
    const env = createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() });

    const res = await download(await linkFromPage(env), env);

    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe(`attachment; filename="r2-object.txt"; filename*=UTF-8''r2-object.txt`);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe(BODY);
  });
});

async function etagOf(link: URL, env: AppEnv): Promise<string> {
  const etag = (await download(link, env)).headers.get("etag");
  if (!etag) throw new Error("R2 objects fixture: the download carried no etag");
  return etag;
}

describe("GET /showcase/platform/r2/download — HTTP semantics", () => {
  const bodyBytes = new TextEncoder().encode(BODY).byteLength;

  it("answers HEAD with the GET's length and etag and no body", async () => {
    const env = createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() });
    const link = await linkFromPage(env);
    const etag = await etagOf(link, env);

    const res = await download(link, env, { method: "HEAD" });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-length")).toBe(String(bodyBytes));
    expect(res.headers.get("etag")).toBe(etag);
    expect(await res.text()).toBe("");
  });

  it("answers 304 with no body to an If-None-Match carrying the GET's etag", async () => {
    const env = createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() });
    const link = await linkFromPage(env);
    const etag = await etagOf(link, env);

    const res = await download(link, env, { headers: { "If-None-Match": etag } });

    expect(res.status).toBe(304);
    expect(res.headers.get("etag")).toBe(etag);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe("");
  });

  it("answers a single byte range with 206 and that slice", async () => {
    const env = createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() });

    const res = await download(await linkFromPage(env), env, { headers: { Range: "bytes=0-6" } });

    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe(`bytes 0-6/${bodyBytes}`);
    expect(res.headers.get("content-length")).toBe("7");
    expect(await res.text()).toBe("Written");
  });
});

describe("GET /showcase/platform/r2/download — refused links", () => {
  it("refuses a link with one character of its signature flipped", async () => {
    const env = createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() });
    const link = await linkFromPage(env);
    const sig = link.searchParams.get("sig") ?? "";
    link.searchParams.set("sig", `${sig.startsWith("a") ? "b" : "a"}${sig.slice(1)}`);

    const res = await download(link, env);

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  it("refuses a link whose key was swapped for another object's, serving none of it", async () => {
    const env = createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2({ "showcase/other.txt": "another object" }) });
    const link = await linkFromPage(env);
    link.searchParams.set("key", "other.txt");

    const res = await download(link, env);

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  it("refuses a link once the clock passes its 15-minute lifetime", async () => {
    const env = createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() });
    const link = await linkFromPage(env);
    setSystemTime(new Date(NOW + 15 * 60 * 1000 + 1000));

    const res = await download(link, env);

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });
});

describe("an R2 outage", () => {
  const DESTRUCTIVE_ALERT = { "data-slot": "alert", "data-tone": "destructive", "data-appearance": "soft" };

  it("answers the page with 503 and the failed notice, and logs the cause once, when the object cannot be read", async () => {
    const { logged, causes } = createLoggedApp();
    const down = { ...createFakeR2(), head: () => Promise.reject(new Error("R2 HEAD failed: 503")) };

    const res = await logged.request(PAGE_URL, {}, createShowcaseEnv({ SHOWCASE_BUCKET: down }));

    expect([res.status, res.headers.get("cache-control")]).toEqual([503, "no-store"]);
    const main = findElement(await res.text(), "main");
    expect([readAttributes(main, 'data-slot="alert"'), alertTitleOf(main)]).toEqual([DESTRUCTIVE_ALERT, "The bucket call failed"]);
    expect(factsOf(main)).toEqual([]);
    expect(causes()).toMatchObject([
      { level: "error", message: "Showcase R2 object read failed", data: { error: { detail: "R2 HEAD failed: 503" } } },
    ]);
  });

  it("answers a write with 503 and the page to retry from, not a redirect, and logs the cause once, when the object cannot be written", async () => {
    const { logged, causes } = createLoggedApp();
    const down = { ...createFakeR2(), put: () => Promise.reject(new Error("R2 PUT failed: 503")) };

    const res = await write(createShowcaseEnv({ SHOWCASE_BUCKET: down }), {}, logged);

    expect([res.status, res.headers.get("location")]).toEqual([503, null]);
    const main = findElement(await res.text(), "main");
    expect([readAttributes(main, 'data-slot="alert"'), alertTitleOf(main)]).toEqual([DESTRUCTIVE_ALERT, "The bucket call failed"]);
    expect(readAttribute(findElement(main, "form"), "action")).toBe(new URL(WRITE_URL).pathname);
    expect(causes()).toMatchObject([
      { level: "error", message: "Showcase R2 object write failed", data: { error: { detail: "R2 PUT failed: 503" } } },
    ]);
  });

  it("carries a token on the failed write's page that the retried write accepts", async () => {
    const down = { ...createFakeR2(), put: () => Promise.reject(new Error("R2 PUT failed: 503")) };
    const page = await (await write(createShowcaseEnv({ SHOWCASE_BUCKET: down }))).text();
    const token = readAttribute(page, "value", `name="${CSRF_FIELD_DEFAULT}"`);

    const retried = await write(createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() }), { "X-CSRF-Token": token });

    expect(retried.status).toBe(303);
  });
});

describe("the SHOWCASE_BUCKET route guard", () => {
  it("fails the page closed with 500 when the bucket is not bound", async () => {
    const res = await app.request(PAGE_URL, {}, createShowcaseEnv({}));

    expect(res.status).toBe(500);
    expect(findElement(await res.text(), "h1")).toBe(ERROR_HEADING);
  });

  it("fails the write closed with 500 when the bucket is not bound", async () => {
    const res = await write(createShowcaseEnv({}));

    expect(res.status).toBe(500);
    expect(findElement(await res.text(), "h1")).toBe(ERROR_HEADING);
  });

  it("fails the download closed with 500 before the signature guard runs, when the bucket is not bound", async () => {
    const link = await linkFromPage(createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() }));

    const res = await download(link, createShowcaseEnv({}));

    expect(res.status).toBe(500);
    expect(findElement(await res.text(), "h1")).toBe(ERROR_HEADING);
  });
});
