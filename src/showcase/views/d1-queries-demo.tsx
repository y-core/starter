/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { CoreIcon } from "@assets";
import { createFormSubmitAttrs, SWAP } from "@y-core/forge/render/htmx";
import type { FC } from "@y-core/forge/render/jsx";
import { Alert, Button, Form, FormField, Link, Select, Textarea } from "@y-core/forge/ui/core";

import { NOTE_BODY_MAX, NOTE_TOPICS } from "../model/notes";
import { SHOWCASE_PATHS } from "../model/paths";
import { D1_QUERIES } from "../model/showcase.content";
import type { NotesBoardData, NotesNotice, NotesPageData } from "../model/types";
import { CatalogPanel } from "./catalog";

/** The id of the board the note form swaps its answer into. @public */
export const SHOW_NOTES_BOARD_ID = "show-notes-board";

const NoticeAlert: FC<{ notice: NotesNotice }> = ({ notice }) =>
  notice.reason === "duplicate" ? (
    <Alert tone='destructive'>
      <Alert.Title>{D1_QUERIES.duplicate.title}</Alert.Title>
      <Alert.Description>{D1_QUERIES.duplicate.description}</Alert.Description>
    </Alert>
  ) : (
    <Alert tone='destructive'>
      <Alert.Title>{D1_QUERIES.failed.title}</Alert.Title>
      <Alert.Description>
        {D1_QUERIES.failed.description} <code>{notice.kind}</code>.
      </Alert.Description>
    </Alert>
  );

/** The D1 queries board: the notice the last call left, then a topic's newest notes with their ids, or the empty notice. @public */
export const NotesBoard: FC<{ data: NotesBoardData }> = ({ data }) => (
  <div id={SHOW_NOTES_BOARD_ID} class='space-y-3'>
    {data.notice === undefined ? null : <NoticeAlert notice={data.notice} />}
    {data.notes.length === 0 ? (
      <p class='text-sm text-muted-foreground'>{D1_QUERIES.empty}</p>
    ) : (
      <ul class='space-y-2'>
        {data.notes.map((note) => (
          <li key={note.id} class='rounded-lg border border-border p-3 text-sm'>
            <p class='text-foreground'>{note.body}</p>
            <p class='mt-1 text-xs text-muted-foreground'>
              {note.topic} · {new Date(note.createdAt).toISOString()} · <code>{note.id}</code>
            </p>
          </li>
        ))}
      </ul>
    )}
  </div>
);

/** The D1 queries page body: the topic links, the note form, the board and the SQL text of its key query and row loader. @public */
export const D1QueriesDemo: FC<{ data: NotesPageData }> = ({ data }) => (
  <div class='mx-auto max-w-5xl min-w-0 flex-1 space-y-6 px-6 py-10 lg:px-10'>
    <h1 class='text-3xl font-bold text-balance text-foreground'>{D1_QUERIES.title}</h1>
    <p class='text-sm text-muted-foreground'>{D1_QUERIES.lede}</p>
    <nav aria-label={D1_QUERIES.topics} class='flex gap-4 text-sm'>
      {NOTE_TOPICS.map((topic) => (
        <Link key={topic} href={`${SHOWCASE_PATHS.d1Queries}?topic=${topic}`} aria-current={topic === data.topic ? "page" : undefined}>
          {topic}
        </Link>
      ))}
    </nav>
    <Form
      action={data.writeHref}
      method='post'
      csrfToken={data.csrfToken}
      class='max-w-lg space-y-4'
      {...createFormSubmitAttrs({ post: data.writeHref, target: `#${SHOW_NOTES_BOARD_ID}`, swap: SWAP.outerHtml })}>
      <FormField>
        <FormField.Label name='topic'>{D1_QUERIES.form.topic}</FormField.Label>
        <Select name='topic' icon={CoreIcon} field={{ name: "topic" }} class='max-w-xs'>
          {NOTE_TOPICS.map((topic) => (
            <Select.Option key={topic} value={topic} selected={topic === data.topic}>
              {topic}
            </Select.Option>
          ))}
        </Select>
      </FormField>
      <FormField>
        <FormField.Label name='body'>{D1_QUERIES.form.body}</FormField.Label>
        <Textarea name='body' rows={3} maxlength={NOTE_BODY_MAX} required field={{ name: "body" }} />
      </FormField>
      <Button type='submit'>{D1_QUERIES.form.submit}</Button>
    </Form>
    <CatalogPanel id='d1-notes' title={D1_QUERIES.board.title} description={D1_QUERIES.board.description}>
      <NotesBoard data={data} />
    </CatalogPanel>
    <CatalogPanel id='d1-queries' title={D1_QUERIES.queries.title} description={D1_QUERIES.queries.description}>
      <dl class='grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]'>
        <dt class='font-medium text-muted-foreground'>{D1_QUERIES.queries.list}</dt>
        <dd class='text-foreground'>
          <code>{data.queries.list}</code>
        </dd>
        <dt class='font-medium text-muted-foreground'>{D1_QUERIES.queries.load}</dt>
        <dd class='text-foreground'>
          <code>{data.queries.load}</code>
        </dd>
      </dl>
    </CatalogPanel>
  </div>
);
