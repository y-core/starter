import { expect, test } from "@playwright/test";
import { serveWorker } from "@y-core/forge/testing/harness";
import type { ServedWorker } from "@y-core/forge/testing/harness";

import { COMPANIONS } from "../companions";

const ISSUER = "https://auth.example.test";
const CLIENT_ID = "01920000-0000-7000-8000-0000000000c1";

let served: ServedWorker;

test.beforeAll(async () => {
  test.setTimeout(200_000);
  served = await serveWorker({ config: "./wrangler.jsonc", dev: true, vars: { AUTH_ISSUER: ISSUER, AUTH_CLIENT_ID: CLIENT_ID }, with: COMPANIONS });
});

test.afterAll(async () => {
  await served?.harness.close();
});

function visit(path: string, ip: string, cookie?: string): Promise<Response> {
  const headers: Record<string, string> = { "CF-Connecting-IP": ip, ...(cookie === undefined ? {} : { cookie }) };
  return fetch(`${served.origin}${path}`, { redirect: "manual", headers });
}

function cookiesOf(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .filter((pair) => !pair.endsWith("="))
    .join("; ");
}

test.describe("the relying routes under workerd, over the AUTH service binding", () => {
  test("sends an anonymous visitor on /admin/backups to sign in, returning to the page", async () => {
    const res = await visit("/admin/backups", "10.0.1.1");

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/auth/signin?next=%2Fadmin%2Fbackups");
  });

  test("sends a sign-in to the auth host's /authorize with this client, its callback and an S256 challenge", async () => {
    const res = await visit("/auth/signin", "10.0.1.2");
    const target = new URL(res.headers.get("location") ?? "");

    expect(res.status).toBe(302);
    expect(`${target.origin}${target.pathname}`).toBe(`${ISSUER}/authorize`);
    expect(target.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(target.searchParams.get("redirect_uri")).toBe(`${served.origin}/auth/callback`);
    expect(target.searchParams.get("code_challenge_method")).toBe("S256");
    expect(target.searchParams.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  test("signs an administrator in through the callback, whose session the binding then resolves on /admin/backups", async () => {
    const ip = "10.0.1.3";
    const started = await visit("/auth/signin?next=%2Fadmin%2Fbackups", ip);
    const state = new URL(started.headers.get("location") ?? "").searchParams.get("state") ?? "";
    const callback = await visit(`/auth/callback?${new URLSearchParams({ code: "c0de", state, iss: ISSUER })}`, ip, cookiesOf(started));

    expect(callback.status).toBe(303);
    expect(callback.headers.get("location")).toBe("/admin/backups");

    const page = await visit("/admin/backups", ip, cookiesOf(callback));

    expect(page.status).toBe(200);
    expect(/<title>([^<]*)<\/title>/.exec(await page.text())?.[1]).toBe("Backups — Forge Studio");
  });
});
