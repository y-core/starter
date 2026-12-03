/* feature:showcase:begin */
CREATE TABLE IF NOT EXISTS showcase_notes (
  id TEXT PRIMARY KEY NOT NULL,
  topic TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS showcase_notes_topic_id ON showcase_notes (topic, id);
/* feature:showcase:end */
