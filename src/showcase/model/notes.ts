import { createFormMultilineText, v } from "@y-core/forge/validation";

export const NOTE_TOPICS = ["idea", "question", "praise"] as const;

/** In characters. */
export const NOTE_BODY_MAX = 280;

export const NOTES_SHOWN = 10;

export const NOTES_KEPT = 20;

export const NOTES_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export const NOTES_INDEX = "showcase_notes_topic_id";

export const NotesQuerySchema = v.object({ topic: v.optional(v.picklist(NOTE_TOPICS), "idea") });

export const NoteFormSchema = v.strictObject({
  topic: v.picklist(NOTE_TOPICS),
  body: v.pipe(
    createFormMultilineText(),
    v.minLength(1, "Write a note first."),
    v.maxLength(NOTE_BODY_MAX, `Keep a note to ${NOTE_BODY_MAX} characters.`),
  ),
});
