import { createFormMultilineText, v } from "@y-core/forge/validation";

/** The topics a D1 queries note may be filed under. @public */
export const NOTE_TOPICS = ["idea", "question", "praise"] as const;

/** The longest note body the board accepts, in characters. @public */
export const NOTE_BODY_MAX = 280;

/** How many of a topic's newest notes the board shows. @public */
export const NOTES_SHOWN = 10;

/** How many notes a topic keeps; each write prunes the topic to make room for itself. @public */
export const NOTES_KEPT = 20;

/** How long a note is kept; each write prunes notes older than this. @public */
export const NOTES_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** The index the board's key query reads a topic's newest ids through. @public */
export const NOTES_INDEX = "showcase_notes_topic_id";

/** The D1 queries page's query: the topic it shows, `idea` when absent. @public */
export const NotesQuerySchema = v.object({ topic: v.optional(v.picklist(NOTE_TOPICS), "idea") });

/** The note form: a known topic and a non-empty body of at most `NOTE_BODY_MAX` characters. @public */
export const NoteFormSchema = v.strictObject({
  topic: v.picklist(NOTE_TOPICS),
  body: v.pipe(
    createFormMultilineText(),
    v.minLength(1, "Write a note first."),
    v.maxLength(NOTE_BODY_MAX, `Keep a note to ${NOTE_BODY_MAX} characters.`),
  ),
});
