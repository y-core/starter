/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import type { AppContext } from "@y-core/forge/context";
import { issueCsrfToken } from "@y-core/forge/form";
import { createFragmentResponse } from "@y-core/forge/http";
import { requestLog, serializeError } from "@y-core/forge/logging";
import { renderToString } from "@y-core/forge/render/jsx";
import type { D1Failure } from "@y-core/forge/storage/db";
import { v } from "@y-core/forge/validation";

import { defineAction, definePage } from "../../app/handlers";
import type { AppEnv } from "../../app/types";
import { database } from "../../db/app/db";
import { NOTES_SHOWN, NoteFormSchema, NotesQuerySchema } from "../model/notes";
import type { NotesPageData, NoteTopic } from "../model/types";
import { showcaseRouteMap } from "../routes";
import { addNote, listNotes, noteIdsByTopic, notesByIds } from "../services/notes";
import { D1QueriesDemo, NotesBoard } from "../views/d1-queries-demo";

function logFailure(c: AppContext<AppEnv>, failure: D1Failure): void {
  requestLog.get(c).error("Showcase notes D1 call failed", { error: serializeError(failure) });
}

async function failedBoard(c: AppContext<AppEnv>, topic: NoteTopic, failure: D1Failure): Promise<Response> {
  logFailure(c, failure);
  const board = <NotesBoard data={{ topic, notes: [], notice: { reason: "failed", kind: failure.kind } }} />;
  return createFragmentResponse(await renderToString(board), 503);
}

/** The D1 queries page: a topic's newest notes read through the key query and the row loader, or 503 naming how the read failed. */
export function createD1QueriesController() {
  return definePage(showcaseRouteMap.d1Queries, {
    cache: "no-store",
    loader: async (c): Promise<NotesPageData | Response> => {
      const query = v.safeParse(NotesQuerySchema, Object.fromEntries(c.url.searchParams));
      if (!query.success) return new Response("Bad Request", { status: 400 });
      const { topic } = query.output;
      const listed = await listNotes(database.client(c), topic);
      if (!listed.ok) logFailure(c, listed.error);
      const writeHref = showcaseRouteMap.d1QueriesWrite.href();
      return {
        topic,
        notes: listed.ok ? listed.data : [],
        notice: listed.ok ? undefined : { reason: "failed", kind: listed.error.kind },
        writeHref,
        csrfToken: await issueCsrfToken(c, writeHref),
        queries: { list: noteIdsByTopic(topic, NOTES_SHOWN).text, load: notesByIds("[]").text },
      };
    },
    view: (c, _config, state) =>
      renderShell(
        c,
        <D1QueriesDemo data={state.data} />,
        { mount: "showcase", page: "d1-queries", meta: { title: "D1 queries", robots: "noindex" } },
        { status: state.data.notice === undefined ? 200 : 503 },
      ),
  });
}

/** The note form's action: files the note and answers the board, 409 with the board when the note is a duplicate, or 503 naming how D1 failed. */
export function createD1QueriesWriteController() {
  return defineAction(showcaseRouteMap.d1QueriesWrite, {
    schema: NoteFormSchema,
    handle: async (note, c) => {
      const db = database.client(c);
      const added = await addNote(db, note);
      if (!added.ok && added.error !== "duplicate") return failedBoard(c, note.topic, added.error);
      const listed = await listNotes(db, note.topic);
      if (!listed.ok) return failedBoard(c, note.topic, listed.error);
      const board = <NotesBoard data={{ topic: note.topic, notes: listed.data, notice: added.ok ? undefined : { reason: "duplicate" } }} />;
      return createFragmentResponse(await renderToString(board), added.ok ? 200 : 409);
    },
  });
}
