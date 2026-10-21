/** An upload stored in wrangler's local R2 and downloaded back through its signed link, inside workerd. */
import { expect, test } from "@playwright/test";
import { CSRF_FIELD_DEFAULT } from "@y-core/forge/testing/form";
import { type ServedWorker, serveWorker } from "@y-core/forge/testing/harness";

import { TURNSTILE_TESTING_ENV } from "../../env";

const ONE_MIB = 1024 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const TURNSTILE_FIELD = "cf-turnstile-response";

let served: ServedWorker;

test.beforeAll(async () => {
  test.setTimeout(200_000);
  served = await serveWorker({ config: "./wrangler.jsonc", dev: true, vars: TURNSTILE_TESTING_ENV });
});

test.afterAll(async () => {
  await served?.harness.close();
});

/** A 1 MiB file opening with the PNG signature, its remaining bytes a pattern a truncation would break. */
function onePngMebibyte(): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(ONE_MIB);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  bytes.set(PNG_SIGNATURE);
  return bytes;
}

/** The `_csrf` token `GET /uploads` renders for its form. */
async function token(ip: string): Promise<string> {
  const html = await fetch(`${served.origin}/uploads`, { headers: { "CF-Connecting-IP": ip } }).then((res) => res.text());
  const match = new RegExp(`name="${CSRF_FIELD_DEFAULT}" value="([^"]*)"`).exec(html);
  if (match?.[1] === undefined) throw new Error("uploads fixture: the upload page rendered no CSRF token");
  return match[1];
}

/** Posts `bytes` as a PNG from `ip`, one per case since the route is rate-limited per caller, answering the status and signed link. */
async function upload(bytes: Uint8Array<ArrayBuffer>, ip: string): Promise<{ status: number; link: URL }> {
  const form = new FormData();
  form.set("file", new File([bytes], "photo.png", { type: "image/png" }));
  form.set(TURNSTILE_FIELD, "any-string");
  const posted = await fetch(`${served.origin}/api/uploads`, {
    method: "POST",
    headers: { "HX-Request": "true", Origin: served.origin, "CF-Connecting-IP": ip, "X-CSRF-Token": await token(ip) },
    body: form,
  });
  const href = /href="([^"]*)"/.exec(await posted.text())?.[1]?.replaceAll("&amp;", "&") ?? "";
  return { status: posted.status, link: new URL(href) };
}

test.describe("an upload under workerd", () => {
  test("stores a 1 MiB PNG in R2 and serves the same bytes back as an attachment through the signed link", async () => {
    const bytes = onePngMebibyte();

    const { status, link } = await upload(bytes, "10.0.1.1");
    const key = link.searchParams.get("key") ?? "";
    const downloaded = await fetch(link);

    expect(status).toBe(200);
    expect(link.origin).toBe(served.origin);
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/);
    expect(downloaded.status).toBe(200);
    expect(new Uint8Array(await downloaded.arrayBuffer())).toEqual(bytes);
    expect(downloaded.headers.get("content-type")).toBe("image/png");
    expect(downloaded.headers.get("content-disposition")).toBe(`attachment; filename="${key}"; filename*=UTF-8''${key}`);
    expect(downloaded.headers.get("x-content-type-options")).toBe("nosniff");
    expect(downloaded.headers.get("cache-control")).toBe("no-store");
  });

  test("refuses a stored upload's link once one character of its signature is flipped", async () => {
    const { status, link } = await upload(new Uint8Array(PNG_SIGNATURE), "10.0.1.2");
    const sig = link.searchParams.get("sig") ?? "";
    link.searchParams.set("sig", `${sig.startsWith("a") ? "b" : "a"}${sig.slice(1)}`);

    const downloaded = await fetch(link);

    expect(status).toBe(200);
    expect(downloaded.status).toBe(403);
    expect(await downloaded.text()).toBe("Forbidden");
  });
});
