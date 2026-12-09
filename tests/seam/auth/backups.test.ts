import { describe, expect, it } from "bun:test";

import { readAttributes, findElement, createFakeAuthD1, createFakeR2, readInnerMarkup } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { app } from "../app";
import { backupObjects, createMinimumEnv } from "../bindings";
import { signedInSession } from "./session";

const USER_ID = "01890a5d-ac96-774b-bcce-b302099a8057";
const BACKUPS_PATH = "/admin/backups";
const CALLER_IP = "203.0.113.1";
const CALLER: Record<string, string> = { "CF-Connecting-IP": CALLER_IP };

const COMPLETE_KEY = "d1-backups/db_local/2026-11-20T03:00:00.000Z-00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683.sql";
const INCOMPLETE_KEY = "d1-backups/db_local/2026-11-21T03:00:00.000Z-00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683.sql";

interface BackupsEnvState {
  admin?: boolean;
  objects?: Record<string, string>;
  limit?: (options: { key: string }) => Promise<{ success: boolean }>;
}

function backupsEnv(state: BackupsEnvState = {}): AppEnv {
  return {
    ...createMinimumEnv(),
    DB: createFakeAuthD1([
      { id: USER_ID, email: "ada@example.com", isAdmin: state.admin === true, factors: [{ kind: "totp-app" }, { kind: "passkey" }] },
    ]),
    BACKUPS: createFakeR2(state.objects ?? backupObjects("2026-11-20T03:00:00.000Z")),
    RATE_LIMITER: { limit: state.limit ?? (async () => ({ success: true })) },
  } as unknown as AppEnv;
}

async function visitSignedIn(env: AppEnv, path = BACKUPS_PATH): Promise<Response> {
  const { cookie } = await signedInSession(env, USER_ID, true);
  return app.request(path, { headers: { ...CALLER, cookie } }, env);
}

function refOf(html: string, tag: string, ref: string): string {
  return findElement(html, tag, `data-ref="${ref}"`);
}

describe("GET /admin/backups — an administrator", () => {
  it("lists a complete dump, offering the command that copies it to disk", async () => {
    const res = await visitSignedIn(backupsEnv({ admin: true }));
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(findElement(html, "title")).toBe("<title>Backups — Forge Studio</title>");
    expect(readInnerMarkup(findElement(html, "time", 'datetime="2026-11-20T03:00:00.000Z"'))).toBe("2026-11-20T03:00:00.000Z");
    expect(readInnerMarkup(refOf(html, "span", "backup-status"))).toBe("Complete");
    expect(readInnerMarkup(refOf(html, "code", "backup-pull"))).toBe(`forge db backup pull ${COMPLETE_KEY}`);
  });

  it("shows a dump whose sidecar was never written as incomplete, and offers no command for it", async () => {
    const objects = { ...backupObjects("2026-11-20T03:00:00.000Z"), ...backupObjects("2026-11-21T03:00:00.000Z", false) };
    const html = await (await visitSignedIn(backupsEnv({ admin: true, objects }))).text();
    const rows = html.match(/<tr\b[^>]*data-ref="backup-row"[^>]*>[\s\S]*?<\/tr>/g) ?? [];

    expect(rows).toHaveLength(2);
    const [incomplete = "", complete = ""] = rows;
    expect(readInnerMarkup(refOf(incomplete, "span", "backup-status"))).toBe("Incomplete");
    expect(readInnerMarkup(refOf(incomplete, "span", "backup-incomplete"))).toBe("The run never finished, so this is not a backup.");
    expect(refOf(incomplete, "code", "backup-pull")).toBe("");
    expect(incomplete).not.toContain(INCOMPLETE_KEY);
    expect(readInnerMarkup(refOf(complete, "code", "backup-pull"))).toBe(`forge db backup pull ${COMPLETE_KEY}`);
  });

  it("says so when the bucket holds no dump of this database", async () => {
    const html = await (await visitSignedIn(backupsEnv({ admin: true, objects: {} }))).text();

    expect(readInnerMarkup(refOf(html, "p", "backups-empty"))).toBe("No backup of this database has been taken yet.");
    expect(refOf(html, "tr", "backup-row")).toBe("");
  });

  it("links the page from the Account menu", async () => {
    const html = await (await visitSignedIn(backupsEnv({ admin: true }))).text();

    const link = findElement(html, "a", 'href="/admin/backups"');

    expect(readInnerMarkup(link)).toBe("Backups");
    expect(readAttributes(link, 'href="/admin/backups"')).toMatchObject({ "data-filter": "admin" });
    expect(readAttributes(link, 'href="/admin/backups"')).not.toHaveProperty("hidden");
  });
});

describe("GET /admin/backups — anyone else", () => {
  it("refuses a signed-in non-administrator with the administrators-only page", async () => {
    const res = await visitSignedIn(backupsEnv());
    const html = await res.text();

    expect(res.status).toBe(403);
    expect(findElement(html, "title")).toBe("<title>Administrators only — Forge Studio</title>");
    expect(html).not.toContain(COMPLETE_KEY);
  });

  it("hides the Account menu's link to the page from a signed-in non-administrator", async () => {
    const html = await (await visitSignedIn(backupsEnv(), "/account")).text();

    expect(readAttributes(html, 'href="/admin/backups"')).toMatchObject({ "data-filter": "admin", hidden: "" });
  });

  it("sends an anonymous visitor to sign in", async () => {
    const res = await app.request(BACKUPS_PATH, { headers: CALLER }, backupsEnv({ admin: true }));

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/auth/signin?next=%2Fadmin%2Fbackups");
  });
});

describe("GET /admin/backups — the console rate limit", () => {
  it("answers 503 to a request carrying no CF-Connecting-IP, and never asks the limiter", async () => {
    const keys: string[] = [];
    const env = backupsEnv({ admin: true, limit: async ({ key }) => (keys.push(key), { success: true }) });
    const res = await app.request(BACKUPS_PATH, {}, env);

    expect(res.status).toBe(503);
    expect(keys).toEqual([]);
  });

  it("keys the page's budget by caller address and path", async () => {
    const keys: string[] = [];
    const env = backupsEnv({ admin: true, limit: async ({ key }) => (keys.push(key), { success: true }) });
    await app.request(BACKUPS_PATH, { headers: CALLER }, env);

    expect(keys).toEqual(["203.0.113.1:/admin/backups"]);
  });

  it("answers 429 once the limiter refuses the caller", async () => {
    const res = await app.request(BACKUPS_PATH, { headers: CALLER }, backupsEnv({ admin: true, limit: async () => ({ success: false }) }));

    expect(res.status).toBe(429);
  });
});
