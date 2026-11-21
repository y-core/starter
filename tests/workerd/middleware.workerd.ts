/** Forge's form pipeline inside workerd, on a fixture route every copy of this repository keeps. */
import { expect, test } from "@playwright/test";
import { CSRF_FIELD_DEFAULT, CSRF_HEADER_DEFAULT, FORM_MAX_BYTES_DEFAULT } from "@y-core/forge/testing/form";
import { serveWorker } from "@y-core/forge/testing/harness";
import type { ServedWorker } from "@y-core/forge/testing/harness";

import { CONFIG_ENV } from "../env";

const PIPELINE_PATH = "/fixture/pipeline";

let served: ServedWorker;

test.beforeAll(async () => {
  test.setTimeout(200_000);
  served = await serveWorker({ config: "./wrangler.jsonc", entry: "tests/workerd/middleware.worker.ts", vars: CONFIG_ENV });
});

test.afterAll(async () => {
  await served?.harness.close();
});

/** A token for the fixture path as the policy mints it for a page, and the session cookie it is bound to, where the app keeps one. */
async function token(): Promise<{ token: string; cookie: Record<string, string> }> {
  const res = await fetch(`${served.origin}${PIPELINE_PATH}`);
  const session = res.headers
    .getSetCookie()
    .find((line) => line.startsWith("__Host-session="))
    ?.split(";")[0];
  return { token: await res.text(), cookie: session === undefined ? {} : { cookie: session } };
}

/** A token in the header the policy reads, beside the session cookie it is bound to. */
async function headerToken(): Promise<Record<string, string>> {
  const minted = await token();
  return { [CSRF_HEADER_DEFAULT]: minted.token, ...minted.cookie };
}

interface Submission {
  fields: Record<string, string>;
  headers?: Record<string, string> | undefined;
}

function submit({ fields, headers = {} }: Submission): Promise<Response> {
  return fetch(`${served.origin}${PIPELINE_PATH}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", Origin: served.origin, ...headers },
    body: new URLSearchParams(fields).toString(),
  });
}

test.describe("POST to a route behind the form pipeline under workerd", () => {
  test("accepts a declared field under a header token", async () => {
    const res = await submit({ fields: { message: "hello" }, headers: await headerToken() });

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });

  test("refuses a body over the form cap with 413, so the streaming meter still runs", async () => {
    const res = await submit({ fields: { message: "x".repeat(FORM_MAX_BYTES_DEFAULT) }, headers: await headerToken() });

    expect(res.status).toBe(413);
  });

  test("reads the token from the body field, where the guard parses the body before the pipeline does", async () => {
    const minted = await token();
    const res = await submit({ fields: { message: "hello", [CSRF_FIELD_DEFAULT]: minted.token }, headers: minted.cookie });

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });

  test("refuses a field the strict schema does not declare with 422", async () => {
    const res = await submit({ fields: { message: "hello", extra: "smuggled" }, headers: await headerToken() });

    expect(res.status).toBe(422);
  });

  test("refuses a submission carrying no token anywhere with 403", async () => {
    const res = await submit({ fields: { message: "hello" } });

    expect(res.status).toBe(403);
  });

  test("refuses a submission from a foreign origin with 403, token and all", async () => {
    const res = await submit({ fields: { message: "hello" }, headers: { ...(await headerToken()), Origin: "https://attacker.example" } });

    expect(res.status).toBe(403);
  });
});
