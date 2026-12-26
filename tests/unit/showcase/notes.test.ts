import { describe, expect, it } from "bun:test";

import { convertBytesToUuid, createD1Client, createUuidv7, D1Failure, deriveUuidv7Floor } from "@y-core/forge/storage/db";
import { createFakeD1 } from "@y-core/forge/testing";
import { v } from "@y-core/forge/validation";

import { NOTES_KEPT, NOTES_MAX_AGE_MS, NOTES_SHOWN, NoteFormSchema, NotesQuerySchema } from "../../../src/showcase/model/notes";
import { addNote, listNotes, noteIdsByTopic, notesByIds, pruneNotesBefore } from "../../../src/showcase/services/notes";

const NOW = 1_795_348_800_000;
const GUARD = "SELECT CASE WHEN changes() = 0 THEN abs(-9223372036854775808) END";
const createNoteRow = (id: string, body: string) => ({ id, topic: "idea", body, created_at: NOW });

describe("noteIdsByTopic and notesByIds", () => {
  it("bind the topic and limit, and the key array, as parameters", () => {
    expect(noteIdsByTopic("idea", NOTES_SHOWN)).toMatchObject({
      text: "SELECT id FROM showcase_notes WHERE topic = ? ORDER BY id DESC LIMIT ?",
      params: ["idea", 10],
    });
    expect(notesByIds('["a","b"]')).toMatchObject({
      text: "SELECT id, topic, body, created_at FROM showcase_notes WHERE id IN (SELECT value FROM json_each(?))",
      params: ['["a","b"]'],
    });
  });
});

describe("pruneNotesBefore", () => {
  const cutoff = NOW - NOTES_MAX_AGE_MS;

  it("binds the least uuidv7 minted at the cutoff", () => {
    expect(pruneNotesBefore(cutoff)).toMatchObject({
      text: "DELETE FROM showcase_notes WHERE id < ?",
      params: [convertBytesToUuid(deriveUuidv7Floor(cutoff))],
    });
  });

  it("sits above an id minted a millisecond before the cutoff, and at or below one minted at it", () => {
    const [floor] = pruneNotesBefore(cutoff).params as [string];

    expect(createUuidv7({ now: () => cutoff - 1 })() < floor).toBe(true);
    expect(createUuidv7({ now: () => cutoff })() >= floor).toBe(true);
  });
});

describe("listNotes", () => {
  it("reads the ids, then every row in one statement, keeping the ids' order and skipping a row that is gone", async () => {
    const db = createFakeD1((sql) => {
      if (sql.startsWith("SELECT id FROM")) return [{ id: "c" }, { id: "b" }, { id: "a" }];
      return [createNoteRow("a", "First"), createNoteRow("c", "Third")];
    });

    const listed = await listNotes(createD1Client(db), "idea");

    expect(listed).toEqual({
      ok: true,
      data: [
        { id: "c", topic: "idea", body: "Third", createdAt: NOW },
        { id: "a", topic: "idea", body: "First", createdAt: NOW },
      ],
    });
    expect(db.calls.map((call) => call.params)).toEqual([["idea", NOTES_SHOWN], ['["c","b","a"]']]);
  });

  it("issues only the key query when the topic holds no note", async () => {
    const db = createFakeD1();

    expect(await listNotes(createD1Client(db), "praise")).toEqual({ ok: true, data: [] });
    expect(db.calls).toHaveLength(1);
  });

  it("answers the classified failure of the row loader's statement", async () => {
    const db = createFakeD1((sql) => (sql.startsWith("SELECT id FROM") ? [{ id: "a" }] : []), {
      // warden-allow apps-code-review-substring-markup — SQL text, not markup
      failOn: (sql) => (sql.includes("json_each") ? new Error("D1_ERROR: D1 DB is overloaded. Too many requests queued.") : null),
    });

    const listed = await listNotes(createD1Client(db), "idea");

    expect(listed.ok ? null : listed.error).toBeInstanceOf(D1Failure);
    expect(listed.ok ? null : (listed.error as D1Failure).kind).toBe("overloaded");
  });
});

describe("addNote", () => {
  const note = { topic: "idea", body: "A note" } as const;

  it("sends the age prune, the topic prune, the insert under the new id and the guard as one batch, and answers the filed note", async () => {
    const db = createFakeD1(undefined, { rowsWritten: (sql) => (sql.startsWith("INSERT") ? 1 : 0) });

    const added = await addNote(createD1Client(db), note, { newId: () => "0193-id", now: () => NOW });

    expect(added).toEqual({ ok: true, data: { id: "0193-id", topic: "idea", body: "A note", createdAt: NOW } });
    expect(db.calls.map((call) => call.params)).toEqual([
      [convertBytesToUuid(deriveUuidv7Floor(NOW - NOTES_MAX_AGE_MS))],
      ["idea", "idea", NOTES_KEPT - 1],
      ["0193-id", "idea", "A note", NOW, "idea", "A note"],
      [],
    ]);
    expect(db.calls.map((call) => call.sql)).toEqual([
      "DELETE FROM showcase_notes WHERE id < ?",
      "DELETE FROM showcase_notes WHERE topic = ? AND id NOT IN (SELECT id FROM showcase_notes WHERE topic = ? ORDER BY id DESC LIMIT ?)",
      "INSERT INTO showcase_notes (id, topic, body, created_at) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM showcase_notes WHERE topic = ? AND body = ?)",
      GUARD,
    ]);
  });

  it("refuses a note whose insert wrote no row as a duplicate", async () => {
    const db = createFakeD1();

    expect(await addNote(createD1Client(db), note)).toEqual({ ok: false, error: "duplicate" });
  });

  it("answers any other failure as the classified D1Failure", async () => {
    const db = createFakeD1(undefined, {
      failOn: (sql) => (sql.startsWith("INSERT") ? new Error("D1_ERROR: no such table: showcase_notes") : null),
    });

    const added = await addNote(createD1Client(db), note);

    expect(added.ok ? null : added.error).toBeInstanceOf(D1Failure);
    expect(added.ok ? null : (added.error as D1Failure).kind).toBe("unavailable");
  });
});

describe("NoteFormSchema and NotesQuerySchema", () => {
  it("accepts a known topic and a trimmed body", () => {
    expect(v.parse(NoteFormSchema, { topic: "question", body: "  Why?\r\nBecause.  " })).toEqual({ topic: "question", body: "Why?\nBecause." });
  });

  const refused: [string, Record<string, string>][] = [
    ["an empty body", { topic: "idea", body: "  " }],
    ["a body over 280 characters", { topic: "idea", body: "x".repeat(281) }],
    ["an unknown topic", { topic: "nope", body: "x" }],
    ["an extra field", { topic: "idea", body: "x", pinned: "1" }],
  ];
  for (const [name, input] of refused) {
    it(`refuses ${name}`, () => {
      expect(v.safeParse(NoteFormSchema, input).success).toBe(false);
    });
  }

  it("defaults the page's topic to idea, and refuses one outside the list", () => {
    expect(v.parse(NotesQuerySchema, {})).toEqual({ topic: "idea" });
    expect(v.safeParse(NotesQuerySchema, { topic: "nope" }).success).toBe(false);
  });
});
