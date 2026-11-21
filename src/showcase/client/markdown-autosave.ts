import { createAutosave } from "@y-core/forge/render/markdown/editor/client";
import type { Autosave, AutosaveTimers } from "@y-core/forge/render/markdown/editor/client";

/** What the draft autosave reads the draft from, writes each save to, and runs its timers on. @internal */
export interface DraftAutosaveOptions {
  read: () => string;
  status: { textContent: string | null };
  timers: AutosaveTimers;
  now: () => Date;
}

/** The editor's autosave, whose save writes the time and the draft's length to the status sink and keeps nothing. @internal */
export function createDraftAutosave(options: DraftAutosaveOptions): Autosave {
  const { read, status, timers, now } = options;
  return createAutosave({
    timers,
    save: () => {
      const time = now().toISOString().slice(11, 19);
      status.textContent = `Draft saved at ${time} UTC — ${read().length} characters`;
    },
  });
}
