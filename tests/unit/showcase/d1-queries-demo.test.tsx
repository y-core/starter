/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { CSRF_FIELD_DEFAULT } from "@y-core/forge/form";
import { readAttribute, findElement, readInnerMarkup, render } from "@y-core/forge/testing";

import type { NotesPageData } from "../../../src/showcase/model/types";
import { D1QueriesDemo, NotesBoard } from "../../../src/showcase/views/d1-queries-demo";

const NOTE = { id: "01936b2e-1a00-7000-8000-000000000001", topic: "idea", body: "Index the topic", createdAt: 1_795_348_800_000 } as const;

const PAGE: NotesPageData = {
  topic: "question",
  notes: [NOTE],
  writeHref: "/showcase/platform/d1/notes",
  csrfToken: "token-1",
  queries: { list: "SELECT id FROM showcase_notes", load: "SELECT id, body FROM showcase_notes" },
};

const alertTextOf = (html: string) => readInnerMarkup(findElement(html, "div", 'data-slot="alert-description"'));
const alertTitleOf = (html: string) => readInnerMarkup(findElement(html, "div", 'data-slot="alert-title"'));

describe("NotesBoard", () => {
  it("lists each note's body, topic, creation time and id", async () => {
    const html = await render(<NotesBoard data={{ topic: "idea", notes: [NOTE] }} />);

    expect(readAttribute(html, "id")).toBe("show-notes-board");
    expect(findElement(html, "li")).toBe(
      '<li class="rounded-lg border border-border p-3 text-sm"><p class="text-foreground">Index the topic</p>' +
        `<p class="mt-1 text-xs text-muted-foreground">idea · 2026-11-22T12:00:00.000Z · <code>${NOTE.id}</code></p></li>`,
    );
    expect(findElement(html, "div", 'data-slot="alert"')).toBe("");
  });

  it("shows the empty notice when the topic holds no note", async () => {
    const html = await render(<NotesBoard data={{ topic: "idea", notes: [] }} />);

    expect(findElement(html, "p")).toBe('<p class="text-sm text-muted-foreground">No notes in this topic yet.</p>');
  });

  it("leads with the duplicate refusal", async () => {
    const html = await render(<NotesBoard data={{ topic: "idea", notes: [NOTE], notice: { reason: "duplicate" } }} />);

    expect([alertTitleOf(html), alertTextOf(html)]).toEqual([
      "Already on the board",
      "That note is already in this topic, so requireRowsWritten rolled the batch back.",
    ]);
    expect(html.indexOf('data-slot="alert"')).toBeLessThan(html.indexOf("<ul"));
  });

  it("names the kind a failed call was classified as", async () => {
    const html = await render(<NotesBoard data={{ topic: "idea", notes: [], notice: { reason: "failed", kind: "timeout" } }} />);

    expect([alertTitleOf(html), alertTextOf(html)]).toEqual([
      "The database call failed",
      "classifyD1Error classified the failure as <code>timeout</code>.",
    ]);
  });
});

describe("D1QueriesDemo", () => {
  it("posts the form to the write route through htmx, swapping the board, with its CSRF token", async () => {
    const html = await render(<D1QueriesDemo data={PAGE} />);

    expect(readAttribute(html, "hx-post", 'data-slot="form"')).toBe("/showcase/platform/d1/notes");
    expect(readAttribute(html, "hx-target", 'data-slot="form"')).toBe("#show-notes-board");
    expect(readAttribute(html, "hx-swap", 'data-slot="form"')).toBe("outerHTML");
    expect(readAttribute(html, "value", `name="${CSRF_FIELD_DEFAULT}"`)).toBe("token-1");
  });

  it("selects the shown topic in the form and marks its link current", async () => {
    const html = await render(<D1QueriesDemo data={PAGE} />);

    expect(readAttribute(html, "aria-current", 'href="/showcase/platform/d1?topic=question"')).toBe("page");
    expect(readAttribute(html, "aria-current", 'href="/showcase/platform/d1?topic=idea"')).toBe("");
    expect(findElement(html, "option", "selected")).toBe('<option data-slot="select-option" value="question" selected>question</option>');
  });

  it("prints the SQL text of the key query and the row loader", async () => {
    const panel = findElement(await render(<D1QueriesDemo data={PAGE} />), "section", 'id="d1-queries"');

    expect([...panel.matchAll(/<code>([^<]*)<\/code>/g)].map((match) => match[1])).toEqual([
      "SELECT id FROM showcase_notes",
      "SELECT id, body FROM showcase_notes",
    ]);
  });
});
