import { expect, test } from "@playwright/test";
import { createD1Client, createUuidv7 } from "@y-core/forge/storage/db";
import { explainPlan, openTestD1, hasTableScan, hasIndexLookup, hasIndexScan } from "@y-core/forge/testing/d1";
import type { TestD1 } from "@y-core/forge/testing/d1";

import { NOTES_INDEX, NOTES_KEPT, NOTES_MAX_AGE_MS } from "../../../src/showcase/model/notes";
import type { NoteTopic } from "../../../src/showcase/model/types";
import { addNote, listNotes, noteIdsByTopic, notesByIds } from "../../../src/showcase/services/notes";

const NOW = 1_795_348_800_000;

const PRIMARY_KEY_INDEX = "sqlite_autoindex_showcase_notes_1";

let d1: TestD1;
let written = 0;

function fileNote(topic: NoteTopic, body: string) {
  const id = `note-${String(written++).padStart(4, "0")}`;
  return addNote(createD1Client(d1.binding), { topic, body }, { newId: () => id, now: () => NOW });
}

function fileNoteAt(topic: NoteTopic, body: string, ms: number) {
  return addNote(createD1Client(d1.binding), { topic, body }, { newId: createUuidv7({ now: () => ms }), now: () => ms });
}

const count = async () => (await d1.rows<{ n: number }>("SELECT count(*) AS n FROM showcase_notes"))[0]?.n;

test.beforeAll(async () => {
  d1 = await openTestD1();
});

test.afterAll(async () => {
  await d1.dispose();
});

test.beforeEach(async () => {
  written = 0;
  await d1.reset();
});

test.describe("the notes service on wrangler's D1 engine", () => {
  test("the key query reaches a topic's newest ids through the topic index, scanning neither it nor the table", async () => {
    for (const body of ["First", "Second", "Third"]) await fileNote("idea", body);

    const query = noteIdsByTopic("idea", 10);
    const plan = await explainPlan(d1, query.text, query.params);

    expect([hasIndexLookup(plan, NOTES_INDEX), hasIndexScan(plan, NOTES_INDEX), hasTableScan(plan, "showcase_notes")]).toEqual([
      true,
      false,
      false,
    ]);
  });

  test("the row loader's statement reaches its rows by primary key, scanning neither its index nor the table", async () => {
    await fileNote("idea", "Loaded by key");

    const query = notesByIds(JSON.stringify(["note-0000"]));
    const plan = await explainPlan(d1, query.text, query.params);

    expect([hasIndexLookup(plan, PRIMARY_KEY_INDEX), hasIndexScan(plan, PRIMARY_KEY_INDEX), hasTableScan(plan, "showcase_notes")]).toEqual([
      true,
      false,
      false,
    ]);
  });

  test("lists a topic's notes newest first, leaving another topic's out", async () => {
    await fileNote("idea", "Older");
    await fileNote("praise", "Elsewhere");
    await fileNote("idea", "Newer");

    const listed = await listNotes(createD1Client(d1.binding), "idea");

    expect(listed).toEqual({
      ok: true,
      data: [
        { id: "note-0002", topic: "idea", body: "Newer", createdAt: NOW },
        { id: "note-0000", topic: "idea", body: "Older", createdAt: NOW },
      ],
    });
  });

  test("refuses a duplicate in a full topic as a duplicate, rolling the prune back with it", async () => {
    for (let i = 0; i < NOTES_KEPT; i++) await fileNote("idea", `Note ${i}`);

    expect(await fileNote("idea", `Note ${NOTES_KEPT - 1}`)).toEqual({ ok: false, error: "duplicate" });
    expect(await count()).toBe(NOTES_KEPT);
  });

  test("keeps a topic to its newest NOTES_KEPT notes", async () => {
    for (let i = 0; i < NOTES_KEPT + 3; i++) await fileNote("idea", `Note ${i}`);
    await fileNote("praise", "Another topic");

    expect(await count()).toBe(NOTES_KEPT + 1);
    expect(await d1.rows("SELECT body FROM showcase_notes WHERE topic = 'idea' ORDER BY id LIMIT 1")).toEqual([{ body: "Note 3" }]);
  });

  test("prunes every note older than NOTES_MAX_AGE_MS on a write, in any topic, keeping one exactly that old", async () => {
    const cutoff = NOW - NOTES_MAX_AGE_MS;
    await fileNoteAt("idea", "A, a millisecond too old", cutoff - 1);
    await fileNoteAt("praise", "B, a millisecond too old", cutoff - 1);
    await fileNoteAt("idea", "C, exactly NOTES_MAX_AGE_MS old", cutoff);

    await fileNoteAt("idea", "D, filed now", NOW);

    expect(await d1.rows("SELECT body FROM showcase_notes ORDER BY id")).toEqual([
      { body: "C, exactly NOTES_MAX_AGE_MS old" },
      { body: "D, filed now" },
    ]);
  });
});
