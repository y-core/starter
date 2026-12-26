import { describe, expect, it } from "bun:test";

import { createFakeR2, findElement, readAttributes, readInnerMarkup } from "@y-core/forge/testing";

import { app, createLoggedApp } from "../app";
import { backupObjects } from "../bindings";
import { createAuthEnv, createVisitor } from "./visitor";

const COMPLETE_KEY = "d1-backups/db_local/2026-11-20T03:00:00.000Z-00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683.sql";
const INCOMPLETE_KEY = "d1-backups/db_local/2026-11-21T03:00:00.000Z-00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683.sql";

async function pageOver(BACKUPS: unknown, through = app): Promise<Response> {
  const { env, issuer } = createAuthEnv(undefined, { BACKUPS });
  issuer.state.role = "admin";
  const visitor = createVisitor(env, through);
  await visitor.signIn();
  return visitor.send("/admin/backups");
}

const backupsPage = (objects: Record<string, string> = backupObjects("2026-11-20T03:00:00.000Z")) => pageOver(createFakeR2(objects));

function refOf(html: string, tag: string, ref: string): string {
  return findElement(html, tag, `data-ref="${ref}"`);
}

describe("GET /admin/backups — what an administrator sees", () => {
  it("lists a complete dump uncached, offering the command that copies it to disk", async () => {
    const res = await backupsPage();
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(findElement(html, "meta", 'name="robots"')).toBe('<meta name="robots" content="noindex">');
    expect(readInnerMarkup(findElement(html, "time", 'datetime="2026-11-20T03:00:00.000Z"'))).toBe("2026-11-20T03:00:00.000Z");
    expect(readInnerMarkup(refOf(html, "span", "backup-status"))).toBe("Complete");
    expect(readInnerMarkup(refOf(html, "code", "backup-pull"))).toBe(`forge db backup pull ${COMPLETE_KEY}`);
  });

  it("shows a dump whose sidecar was never written as incomplete, newest first, and offers no command for it", async () => {
    const html = await (
      await backupsPage({ ...backupObjects("2026-11-20T03:00:00.000Z"), ...backupObjects("2026-11-21T03:00:00.000Z", false) })
    ).text();
    const rows = html.match(/<tr\b[^>]*data-ref="backup-row"[^>]*>[\s\S]*?<\/tr>/g) ?? [];

    expect(rows).toHaveLength(2);
    const [incomplete = "", complete = ""] = rows;
    expect(readInnerMarkup(refOf(incomplete, "span", "backup-status"))).toBe("Incomplete");
    expect(readInnerMarkup(refOf(incomplete, "span", "backup-incomplete"))).toBe("The run never finished, so this is not a backup.");
    expect(refOf(incomplete, "code", "backup-pull")).toBe("");
    // warden-allow apps-code-review-substring-markup — the key's absence from anywhere in the row, whichever element could hold it
    expect(incomplete).not.toContain(INCOMPLETE_KEY);
    expect(readInnerMarkup(refOf(complete, "code", "backup-pull"))).toBe(`forge db backup pull ${COMPLETE_KEY}`);
  });

  it("says so when the bucket holds no dump of this database", async () => {
    const html = await (await backupsPage({})).text();

    expect(readInnerMarkup(refOf(html, "p", "backups-empty"))).toBe("No backup of this database has been taken yet.");
    expect(refOf(html, "tr", "backup-row")).toBe("");
  });
});

describe("GET /admin/backups — a bucket it cannot read", () => {
  it("answers 503 uncached with the failed notice, and logs the cause once, when the listing fails", async () => {
    const { logged, causes } = createLoggedApp();
    const down = { ...createFakeR2(), list: () => Promise.reject(new Error("R2 LIST failed: 503")) };

    const res = await pageOver(down, logged);
    const html = await res.text();

    expect([res.status, res.headers.get("cache-control")]).toEqual([503, "no-store"]);
    expect(readAttributes(html, 'data-slot="alert"')).toEqual({ "data-slot": "alert", "data-tone": "destructive", "data-appearance": "soft" });
    expect(readInnerMarkup(findElement(html, "div", 'data-slot="alert-title"'))).toBe("The backups cannot be listed");
    expect(refOf(html, "p", "backups-empty")).toBe("");
    expect(causes()).toMatchObject([{ level: "error", message: "Backups listing failed", data: { error: { detail: "R2 LIST failed: 503" } } }]);
  });

  it("fails closed with 500 when the bucket is not bound, since that is a misconfiguration and not an outage", async () => {
    expect((await pageOver(undefined)).status).toBe(500);
  });
});
