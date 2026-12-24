import { err, ok } from "@y-core/forge/result";
import type { Result } from "@y-core/forge/result";
import { convertBytesToUuid, createRowLoader, deriveUuidv7Floor, requireRowsWritten, sql, generateUuidv7 } from "@y-core/forge/storage/db";
import type { D1Client, D1Failure, SqlFragment } from "@y-core/forge/storage/db";

import { NOTES_KEPT, NOTES_MAX_AGE_MS, NOTES_SHOWN } from "../model/notes";
import type { NoteInput, NoteTopic, ShowcaseNote, ShowcaseNoteRow } from "../model/types";

/** The key query: a topic's newest `limit` note ids, read through the topic index. */
export function noteIdsByTopic(topic: NoteTopic, limit: number): SqlFragment {
  return sql`SELECT id FROM showcase_notes WHERE topic = ${topic} ORDER BY id DESC LIMIT ${limit}`;
}

/** The row loader's statement: every note whose id is in the JSON array `keysJson`. */
export function notesByIds(keysJson: string): SqlFragment {
  return sql`SELECT id, topic, body, created_at FROM showcase_notes WHERE id IN (SELECT value FROM json_each(${keysJson}))`;
}

/** The age prune: every note, in any topic, whose uuidv7 id was minted before `cutoffMs`. */
export function pruneNotesBefore(cutoffMs: number): SqlFragment {
  // row-removal-authorized-by: the NOTES_MAX_AGE_MS retention on this public demo table
  return sql`DELETE FROM showcase_notes WHERE id < ${convertBytesToUuid(deriveUuidv7Floor(cutoffMs))}`;
}

/** A topic's newest notes, newest first: their ids by the key query, then every row in one statement through `createRowLoader`. */
export async function listNotes(db: D1Client, topic: NoteTopic): Promise<Result<readonly ShowcaseNote[], D1Failure>> {
  const ids = await db.query<{ id: string }>(noteIdsByTopic(topic, NOTES_SHOWN));
  if (!ids.ok) return err(ids.error);
  const loader = createRowLoader<string, ShowcaseNoteRow>(db, { select: notesByIds, keyOf: (row) => row.id });
  const loaded = await Promise.all(ids.data.map(({ id }) => loader.load(id)));
  const notes: ShowcaseNote[] = [];
  for (const outcome of loaded) {
    if (!outcome.ok) return err(outcome.error);
    if (outcome.data !== null) notes.push({ id: outcome.data.id, topic, body: outcome.data.body, createdAt: outcome.data.created_at });
  }
  return ok(notes);
}

/** Files a note under a fresh uuidv7 id, pruning notes past `NOTES_MAX_AGE_MS` and its topic to make room, or refuses it as a duplicate of a note already in the topic. */
export async function addNote(
  db: D1Client,
  note: NoteInput,
  deps: { newId?: (() => string) | undefined; now?: (() => number) | undefined } = {},
): Promise<Result<ShowcaseNote, "duplicate" | D1Failure>> {
  const filed: ShowcaseNote = { id: (deps.newId ?? generateUuidv7)(), topic: note.topic, body: note.body, createdAt: (deps.now ?? Date.now)() };
  const written = await db.batch([
    pruneNotesBefore(filed.createdAt - NOTES_MAX_AGE_MS),
    // row-removal-authorized-by: the NOTES_KEPT retention cap on this public demo table, pruning a topic's oldest notes
    sql`DELETE FROM showcase_notes WHERE topic = ${filed.topic} AND id NOT IN (SELECT id FROM showcase_notes WHERE topic = ${filed.topic} ORDER BY id DESC LIMIT ${NOTES_KEPT - 1})`,
    sql`INSERT INTO showcase_notes (id, topic, body, created_at) SELECT ${filed.id}, ${filed.topic}, ${filed.body}, ${filed.createdAt} WHERE NOT EXISTS (SELECT 1 FROM showcase_notes WHERE topic = ${filed.topic} AND body = ${filed.body})`,
    requireRowsWritten(),
  ]);
  if (written.ok) return ok(filed);
  return written.error.kind === "guard" ? err("duplicate") : err(written.error);
}
