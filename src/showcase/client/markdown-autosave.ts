// warden-allow apps-code-review-client-import — this file is itself a browser module, which no Worker file imports
import { createAutosave } from "@y-core/forge/render/markdown/editor/client";
// warden-allow apps-code-review-client-import — a type-only import, erased from the build
import type { Autosave, AutosaveTimers } from "@y-core/forge/render/markdown/editor/client";

interface DraftAutosaveOptions {
  read: () => string;
  status: { textContent: string | null };
  timers: AutosaveTimers;
  now: () => Date;
}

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
