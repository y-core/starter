import { describe, expect, it } from "bun:test";

import { CSRF_FIELD_DEFAULT } from "@y-core/forge/form";
import { createUuidv7 } from "@y-core/forge/storage/db";
import { readAttributes, findElement, findElements, createFakeD1, readInnerMarkup, issueTestCsrfToken, findTag } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { APP_KEY, createTestEnv } from "../../env";
import { createSpentLimiter } from "../../limiter";
import { app } from "../app";
import { SITE_ORIGIN } from "../bindings";
import { createShowcaseEnv } from "./env";

const pageUrl = `${SITE_ORIGIN}/showcase/platform/d1`;
const WRITE_PATH = "/showcase/platform/d1/notes";
const writeUrl = `${SITE_ORIGIN}${WRITE_PATH}`;
const OVERLOADED = "D1_ERROR: D1 DB is overloaded. Too many requests queued.";
const FAILED_NOTICE = "classifyD1Error classified the failure as <code>overloaded</code>.";
const IDS_SQL = "SELECT id FROM showcase_notes WHERE topic = ? ORDER BY id DESC LIMIT ?";
const ROWS_SQL = "SELECT id, topic, body, created_at FROM showcase_notes WHERE id IN (SELECT value FROM json_each(?))";
const DUPLICATE_NOTICE = "That note is already in this topic, so requireRowsWritten rolled the batch back.";

interface StoredNote {
  id: string;
  topic: string;
  body: string;
  created_at: number;
}

const nextId = createUuidv7({ now: () => 1_795_348_800_000 });
const stored = (topic: string, body: string): StoredNote => ({ id: nextId(), topic, body, created_at: 1_795_348_800_000 });

function notesDb(seed: StoredNote[] = [], failOn: (sql: string) => Error | null = () => null) {
  const rows = [...seed];
  const db = createFakeD1(
    (sql, params) => {
      if (sql.startsWith("SELECT id FROM showcase_notes")) {
        const [topic, limit] = params;
        const newest = rows.filter((row) => row.topic === topic).toSorted((a, b) => b.id.localeCompare(a.id));
        return newest.slice(0, Number(limit)).map(({ id }) => ({ id }));
      }
      // warden-allow apps-code-review-substring-markup — SQL text, not markup
      if (sql.includes("json_each")) {
        const keys = JSON.parse(String(params[0])) as string[];
        // warden-allow apps-code-review-substring-markup — membership in an array of ids
        return rows.filter((row) => keys.includes(row.id));
      }
      return [];
    },
    {
      failOn,
      rowsWritten: (sql, params) => {
        if (!sql.startsWith("INSERT INTO showcase_notes")) return 0;
        const [id, topic, body, createdAt] = params as [string, string, string, number];
        if (rows.some((row) => row.topic === topic && row.body === body)) return 0;
        rows.push({ id, topic, body, created_at: createdAt });
        return 1;
      },
    },
  );
  return { db, rows };
}

const FORM_POST = {
  "Content-Type": "application/x-www-form-urlencoded",
  "Sec-Fetch-Site": "same-origin",
  Origin: SITE_ORIGIN,
  "CF-Connecting-IP": "203.0.113.1",
};

async function post(env: AppEnv, fields: Record<string, string>, headers: Record<string, string> = {}): Promise<Response> {
  const body = new URLSearchParams({ [CSRF_FIELD_DEFAULT]: await issueTestCsrfToken(APP_KEY, WRITE_PATH), ...fields }).toString();
  return app.request(writeUrl, { method: "POST", body, headers: { ...FORM_POST, ...headers } }, env);
}

const inserts = (db: ReturnType<typeof notesDb>["db"]) => db.calls.filter((call) => call.sql.startsWith("INSERT"));
const boardOf = (html: string) => {
  const panel = findElement(html, "section", 'id="d1-notes"');
  const open = findTag(panel, 'id="show-notes-board"');
  return open === "" ? "" : panel.slice(panel.indexOf(open));
};
const emptyNoticeOf = (board: string) => readInnerMarkup(findElement(board, "p"));

const extraOf = (element: string, ...children: string[]) => {
  const extra = readInnerMarkup(element).replace(children.join(""), "");
  return extra === "" ? {} : { extra };
};

const notesOf = (board: string) =>
  findElements(board, "li").map((note) => {
    const [body = "", meta = ""] = findElements(note, "p");
    return { body: readInnerMarkup(body), meta: readInnerMarkup(meta), ...extraOf(note, body, meta) };
  });

const alertsOf = (board: string) =>
  findElements(board, "div", 'data-slot="alert"').map((alert) => {
    const title = findElement(alert, "div", 'data-slot="alert-title"');
    const description = findElement(alert, "div", 'data-slot="alert-description"');
    return {
      attrs: readAttributes(alert),
      title: readInnerMarkup(title),
      description: readInnerMarkup(description),
      ...extraOf(alert, title, description),
    };
  });

const codesOf = (html: string) => findElements(html, "code").map(readInnerMarkup);

const metaOf = (note: StoredNote) => `${note.topic} · ${new Date(note.created_at).toISOString()} · <code>${note.id}</code>`;
const DESTRUCTIVE_ALERT = { "data-slot": "alert", "data-tone": "destructive", "data-appearance": "soft" };

describe("GET /showcase/platform/d1", () => {
  it("answers 200 with the topic's notes newest first, each with its id, and the SQL of both reads", async () => {
    const older = stored("idea", "Older idea");
    const newer = stored("idea", "Newer idea");
    const { db } = notesDb([older, newer, stored("praise", "Not an idea")]);

    const res = await app.request(pageUrl, {}, createShowcaseEnv({ DB: db }));
    const html = await res.text();

    expect([res.status, res.headers.get("content-type"), res.headers.get("cache-control")]).toEqual([200, "text/html; charset=utf-8", "no-store"]);
    expect(notesOf(boardOf(html))).toEqual([
      { body: "Newer idea", meta: metaOf(newer) },
      { body: "Older idea", meta: metaOf(older) },
    ]);
    expect(alertsOf(boardOf(html))).toEqual([]);
    expect(codesOf(findElement(html, "section", 'id="d1-queries"'))).toEqual([IDS_SQL, ROWS_SQL]);
  });

  it("reads the ids, then every row in one row-loader statement", async () => {
    const { db } = notesDb([stored("idea", "One"), stored("idea", "Two"), stored("idea", "Three")]);

    await app.request(pageUrl, {}, createShowcaseEnv({ DB: db }));

    // warden-allow apps-code-review-substring-markup — SQL text, not markup
    expect(db.calls.filter((call) => call.sql.includes("showcase_notes")).map((call) => call.sql)).toEqual([IDS_SQL, ROWS_SQL]);
  });

  it("shows the topic the query names, and its empty notice", async () => {
    const { db } = notesDb([stored("idea", "An idea")]);

    const res = await app.request(`${pageUrl}?topic=question`, {}, createShowcaseEnv({ DB: db }));
    const board = boardOf(await res.text());

    expect(res.status).toBe(200);
    expect(notesOf(board)).toEqual([]);
    expect(alertsOf(board)).toEqual([]);
    expect(emptyNoticeOf(board)).toBe("No notes in this topic yet.");
  });

  it("refuses a topic no link can produce with 400", async () => {
    const res = await app.request(`${pageUrl}?topic=nope`, {}, createShowcaseEnv({ DB: notesDb().db }));

    expect([res.status, await res.text()]).toEqual([400, "Bad Request"]);
  });

  it("answers 503 naming the kind classifyD1Error gave a failed read", async () => {
    const { db } = notesDb([stored("idea", "Unreachable")], () => new Error(OVERLOADED));

    const res = await app.request(pageUrl, {}, createShowcaseEnv({ DB: db }));
    const board = boardOf(await res.text());

    expect(res.status).toBe(503);
    expect(alertsOf(board)).toEqual([{ attrs: DESTRUCTIVE_ALERT, title: "The database call failed", description: FAILED_NOTICE }]);
    expect(notesOf(board)).toEqual([]);
  });
});

describe("POST /showcase/platform/d1/notes", () => {
  it("files the note under a uuidv7 id and answers the board holding it", async () => {
    const seed = stored("idea", "Already here");
    const { db, rows } = notesDb([seed]);

    const res = await post(createShowcaseEnv({ DB: db }), { topic: "idea", body: "  A fresh idea  " });
    const html = await res.text();
    const filed = rows.at(-1) as StoredNote;

    expect([res.status, res.headers.get("content-type")]).toEqual([200, "text/html; charset=utf-8"]);
    expect(readAttributes(html)).toEqual({ id: "show-notes-board" });
    expect(notesOf(html)).toEqual([
      { body: "A fresh idea", meta: metaOf(filed) },
      { body: "Already here", meta: metaOf(seed) },
    ]);
    // warden-allow apps-code-review-substring-markup — a generated id, matched by its shape
    expect(filed.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("refuses a duplicate in the topic with 409 through requireRowsWritten, answering the unchanged board", async () => {
    const seed = stored("idea", "Said before");
    const { db, rows } = notesDb([seed]);

    const res = await post(createShowcaseEnv({ DB: db }), { topic: "idea", body: "Said before" });
    const html = await res.text();

    expect(res.status).toBe(409);
    expect(alertsOf(html)).toEqual([{ attrs: DESTRUCTIVE_ALERT, title: "Already on the board", description: DUPLICATE_NOTICE }]);
    expect(notesOf(html)).toEqual([{ body: "Said before", meta: metaOf(seed) }]);
    expect(rows).toHaveLength(1);
  });

  it("files the same body under another topic", async () => {
    const { db, rows } = notesDb([stored("idea", "Said before")]);

    const res = await post(createShowcaseEnv({ DB: db }), { topic: "praise", body: "Said before" });

    expect(res.status).toBe(200);
    expect(rows).toHaveLength(2);
  });

  it("answers 503 naming the kind classifyD1Error gave a failed write", async () => {
    const { db, rows } = notesDb([], (sql) => (sql.startsWith("INSERT") ? new Error(OVERLOADED) : null));

    const res = await post(createShowcaseEnv({ DB: db }), { topic: "idea", body: "Never filed" });
    const html = await res.text();

    expect(res.status).toBe(503);
    expect(alertsOf(html)).toEqual([{ attrs: DESTRUCTIVE_ALERT, title: "The database call failed", description: FAILED_NOTICE }]);
    expect(notesOf(html)).toEqual([]);
    expect(emptyNoticeOf(html)).toBe("No notes in this topic yet.");
    expect(rows).toEqual([]);
  });

  describe("refuses before any write", () => {
    const refusals: [string, (env: AppEnv) => Promise<Response>, number][] = [
      ["a JSON body with 415", (env) => post(env, { topic: "idea", body: "x" }, { "Content-Type": "application/json" }), 415],
      [
        "a cross-site Origin with 403",
        (env) => post(env, { topic: "idea", body: "x" }, { Origin: "https://evil.com", "Sec-Fetch-Site": "cross-site" }),
        403,
      ],
      [
        "a post carrying neither Origin nor Fetch-Metadata with 403",
        async (env) => {
          const body = new URLSearchParams({ [CSRF_FIELD_DEFAULT]: await issueTestCsrfToken(APP_KEY, WRITE_PATH), topic: "idea", body: "x" });
          const headers = { "Content-Type": "application/x-www-form-urlencoded", "CF-Connecting-IP": "203.0.113.1" };
          return app.request(writeUrl, { method: "POST", body: body.toString(), headers }, env);
        },
        403,
      ],
      [
        "a post over the showcase budget with 429",
        async (env) =>
          post(createTestEnv({ ...env, SHOWCASE_RATE_LIMITER: await createSpentLimiter(`${FORM_POST["CF-Connecting-IP"]}:${WRITE_PATH}`) }), {
            topic: "idea",
            body: "x",
          }),
        429,
      ],
      [
        "a post when SHOWCASE_RATE_LIMITER is absent with 503",
        (env) => {
          const { SHOWCASE_RATE_LIMITER: _absent, ...unbound } = env;
          return post(createTestEnv(unbound), { topic: "idea", body: "x" });
        },
        503,
      ],
      [
        "a post carrying no CSRF token with 403",
        (env) => app.request(writeUrl, { method: "POST", body: "topic=idea&body=x", headers: FORM_POST }, env),
        403,
      ],
      [
        "a token minted for another path with 403",
        async (env) => {
          const body = new URLSearchParams({
            [CSRF_FIELD_DEFAULT]: await issueTestCsrfToken(APP_KEY, "/showcase/platform/r2/write"),
            topic: "idea",
            body: "x",
          });
          return app.request(writeUrl, { method: "POST", body: body.toString(), headers: FORM_POST }, env);
        },
        403,
      ],
      ["an empty body with 422", (env) => post(env, { topic: "idea", body: "   " }), 422],
      ["a body over 280 characters with 422", (env) => post(env, { topic: "idea", body: "x".repeat(281) }), 422],
      ["an unknown topic with 422", (env) => post(env, { topic: "nope", body: "x" }), 422],
      ["an extra field with 422", (env) => post(env, { topic: "idea", body: "x", pinned: "1" }), 422],
    ];

    for (const [name, send, status] of refusals) {
      it(name, async () => {
        const { db } = notesDb();

        const res = await send(createShowcaseEnv({ DB: db }));

        expect(res.status).toBe(status);
        expect(inserts(db)).toEqual([]);
      });
    }

    it("a post carrying no CF-Connecting-IP with 503", async () => {
      const { db } = notesDb();
      const { "CF-Connecting-IP": _absent, ...headers } = FORM_POST;
      const body = new URLSearchParams({ [CSRF_FIELD_DEFAULT]: await issueTestCsrfToken(APP_KEY, WRITE_PATH), topic: "idea", body: "x" });

      const res = await app.request(writeUrl, { method: "POST", body: body.toString(), headers }, createShowcaseEnv({ DB: db }));

      expect([res.status, await res.text()]).toEqual([503, "Service Unavailable"]);
      expect(inserts(db)).toEqual([]);
    });
  });

  it("is not served to a GET", async () => {
    const res = await app.request(writeUrl, {}, createShowcaseEnv({ DB: notesDb().db }));

    expect(res.status).toBe(404);
  });
});
