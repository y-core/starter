import { describe, expect, it } from "bun:test";

import { AUTOSAVE_DEBOUNCE_MS, AUTOSAVE_MAX_WAIT_MS } from "@y-core/forge/render/markdown/editor/client";
import type { AutosaveTimers } from "@y-core/forge/render/markdown/editor/client";

import { createDraftAutosave } from "../../../src/showcase/client/markdown-autosave";

const INITIAL = "Autosave starts when the editor loads.";

function createFakeTimers(): AutosaveTimers & { advance(ms: number): void } {
  let clock = 0;
  let nextId = 1;
  const pending = new Map<number, { at: number; fn: () => void }>();
  return {
    setTimeout: (fn, ms) => {
      pending.set(nextId, { at: clock + ms, fn });
      return nextId++;
    },
    clearTimeout: (id) => {
      pending.delete(id);
    },
    advance: (ms) => {
      const until = clock + ms;
      for (;;) {
        const due = [...pending].filter(([, timer]) => timer.at <= until).sort(([, a], [, b]) => a.at - b.at)[0];
        if (due === undefined) break;
        pending.delete(due[0]);
        clock = due[1].at;
        due[1].fn();
      }
      clock = until;
    },
  };
}

function setup(draft = "# Draft") {
  const timers = createFakeTimers();
  const status = { textContent: INITIAL as string | null };
  const saves: string[] = [];
  const autosave = createDraftAutosave({
    read: () => draft,
    status: {
      get textContent() {
        return status.textContent;
      },
      set textContent(text) {
        status.textContent = text;
        saves.push(text ?? "");
      },
    },
    timers,
    now: () => new Date("2026-11-22T09:05:07.123Z"),
  });
  return { autosave, timers, status, saves };
}

describe("createDraftAutosave", () => {
  it("saves nothing before the debounce fires, then writes the time and the draft's length", () => {
    const { autosave, timers, status } = setup();
    autosave.touch();
    timers.advance(AUTOSAVE_DEBOUNCE_MS - 1);
    expect(status.textContent).toBe(INITIAL);
    timers.advance(1);
    expect(status.textContent).toBe("Draft saved at 09:05:07 UTC — 7 characters");
  });

  it("saves once at the max wait while touches keep arriving inside the debounce", () => {
    const { autosave, timers, saves } = setup();
    for (let elapsed = 0; elapsed < AUTOSAVE_MAX_WAIT_MS; elapsed += AUTOSAVE_DEBOUNCE_MS / 2) {
      autosave.touch();
      timers.advance(AUTOSAVE_DEBOUNCE_MS / 2);
    }
    expect(saves).toEqual(["Draft saved at 09:05:07 UTC — 7 characters"]);
  });

  it("saves at once on flush while a touch is pending", () => {
    const { autosave, saves } = setup();
    autosave.touch();
    autosave.flush();
    expect(saves).toEqual(["Draft saved at 09:05:07 UTC — 7 characters"]);
  });

  it("writes nothing on flush when nothing is pending", () => {
    const { autosave, saves } = setup();
    autosave.flush();
    expect(saves).toEqual([]);
  });

  it("drops a pending save on dispose, and ignores every later touch", () => {
    const { autosave, timers, saves } = setup();
    autosave.touch();
    autosave.dispose();
    autosave.touch();
    timers.advance(AUTOSAVE_MAX_WAIT_MS);
    expect(saves).toEqual([]);
  });

  it("is dirty from a touch until the save", () => {
    const { autosave, timers } = setup();
    const before = autosave.dirty();
    autosave.touch();
    const touched = autosave.dirty();
    timers.advance(AUTOSAVE_DEBOUNCE_MS);
    expect([before, touched, autosave.dirty()]).toEqual([false, true, false]);
  });
});
