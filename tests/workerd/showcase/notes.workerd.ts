/** The D1 queries page's notes service on wrangler's D1 engine: the read plans through the topic index, and the guarded write's rollback. */
import { expect, test } from "@playwright/test";
import { createD1Client } from "@y-core/forge/storage/db";
import { explainPlan, openTestD1, hasTableScan, hasIndexLookup } from "@y-core/forge/testing/d1";
import type { TestD1 } from "@y-core/forge/testing/d1";

import { NOTES_INDEX, NOTES_KEPT } from "../../../src/showcase/model/notes";
import type { NoteTopic } from "../../../src/showcase/model/types";
import { addNote, listNotes, noteIdsByTopic, notesByIds } from "../../../src/showcase/services/notes";

let d1: TestD1;
let written = 0;

/** Files `body` under `topic` through the service, with ids that sort in the order the notes were written. */
function fileNote(topic: NoteTopic, body: string) {
  const id = `note-${String(written++).padStart(4, "0")}`;
  return addNote(createD1Client(d1.binding), { topic, body }, { newId: () => id, now: () => 0 });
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
  test("the key query reaches a topic's newest ids through the topic index, scanning no table", async () => {
    for (const body of ["First", "Second", "Third"]) await fileNote("idea", body);

    const query = noteIdsByTopic("idea", 10);
    const plan = await explainPlan(d1, query.text, query.params);

    expect([hasIndexLookup(plan, NOTES_INDEX), hasTableScan(plan, "showcase_notes")]).toEqual([true, false]);
  });

  test("the row loader's statement reaches its rows by primary key, scanning no table", async () => {
    await fileNote("idea", "Loaded by key");

    const query = notesByIds(JSON.stringify(["note-0000"]));
    const plan = await explainPlan(d1, query.text, query.params);

    expect(hasTableScan(plan, "showcase_notes")).toBe(false);
  });

  test("lists a topic's notes newest first, leaving another topic's out", async () => {
    await fileNote("idea", "Older");
    await fileNote("praise", "Elsewhere");
    await fileNote("idea", "Newer");

    const listed = await listNotes(createD1Client(d1.binding), "idea");

    expect(listed).toEqual({
      ok: true,
      data: [
        { id: "note-0002", topic: "idea", body: "Newer", createdAt: 0 },
        { id: "note-0000", topic: "idea", body: "Older", createdAt: 0 },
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
});
