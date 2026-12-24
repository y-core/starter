/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import {
  createAsyncDialogTriggerAttrs,
  createInfiniteScrollAttrs,
  createOobAppendAttrs,
  createOobSwapAttrs,
  renderSuccess,
  renderValidationErrors,
} from "@y-core/forge/render/htmx";
import type { FC } from "@y-core/forge/render/jsx";
import { cn, Button, Dialog, FormField, Input } from "@y-core/forge/ui/core";

import { DIALOG_TOPICS, HEADER_STEPS, OOB_ITEMS, showcaseFeedPage } from "../model/fragments";
import { SHOWCASE_PATHS } from "../model/paths";
import type { DialogData, FeedData, HeadersData, OobData, ValidateFormData } from "../model/types";
import { CatalogNote, CatalogPanel } from "./catalog";

/** @public */ export const SHOW_FEED_ID = "show-feed";
/** @public */ export const SHOW_DIALOG_ID = "show-async-dialog";
/** @public */ export const SHOW_DIALOG_BODY_ID = "show-async-dialog-body";
/** @public */ export const SHOW_OOB_LOG_ID = "show-oob-log";
/** @public */ export const SHOW_OOB_BADGE_ID = "show-oob-badge";
/** @public */ export const SHOW_VALIDATE_FORM_ID = "show-validate-form-result";
/** @public */ export const SHOW_HEADERS_ID = "show-headers-result";
/** @public */ export const SHOW_HEADERS_EVENT = "show-headers-stepped";

/** The success message the validation-errors form answers when both fields pass. @public */
export const VALIDATE_FORM_SUCCESS = "Looks good — nothing was saved.";

const feedRowClass = cn("rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground");

/** One page of the infinite list's rows; the last row of a page before the end loads the next when revealed. @public */
export const FeedFragment: FC<{ data: FeedData }> = ({ data }) => {
  const { items, next } = data;
  return (
    <>
      {items.map((item, index) => {
        const sentinel = next !== null && index === items.length - 1;
        return (
          <li
            key={item}
            class={feedRowClass}
            {...(sentinel ? createInfiniteScrollAttrs({ get: `${SHOWCASE_PATHS.api.feed}?page=${next}`, target: `#${SHOW_FEED_ID}` }) : {})}>
            {item}
          </li>
        );
      })}
      {next === null ? <li class='py-2 text-center text-sm text-muted-foreground'>End of list</li> : null}
    </>
  );
};

/** The async dialog's body for one topic. @public */
export const DialogBodyFragment: FC<{ data: DialogData }> = ({ data }) => (
  <>
    <h3 class='text-sm font-semibold text-foreground'>{data.title}</h3>
    <p class='text-sm text-pretty text-muted-foreground'>{data.body}</p>
  </>
);

/** Two out-of-band elements: a row appended to the log and the badge replaced whole. @public */
export const OobFragment: FC<{ data: OobData }> = ({ data }) => (
  <>
    <div {...createOobAppendAttrs(`#${SHOW_OOB_LOG_ID}`)}>
      <li>Added {data.item}</li>
    </div>
    <span id={SHOW_OOB_BADGE_ID} class='text-sm text-muted-foreground' {...createOobSwapAttrs({ selector: `#${SHOW_OOB_BADGE_ID}` })}>
      Last added: {data.item}
    </span>
  </>
);

/** The validation-errors form's result: every failed field's message, or the success banner. @public */
export const ValidateFormFragment: FC<{ data: ValidateFormData }> = ({ data }) => (
  <>{data.errors.length > 0 ? renderValidationErrors(data.errors) : renderSuccess(VALIDATE_FORM_SUCCESS)}</>
);

const shown = (value: string) => (value === "" ? "—" : value);

/** The `HX-*` request headers the response-headers route read, beside the step it pushed. @public */
export const HeadersFragment: FC<{ data: HeadersData }> = ({ data }) => {
  const rows: readonly [string, string][] = [
    ["Step", data.step],
    ["enabled", String(data.hx.enabled)],
    ["boosted", String(data.hx.boosted)],
    ["requestType", shown(data.hx.requestType)],
    ["source", shown(data.hx.source)],
    ["target", shown(data.hx.target)],
    ["currentUrl", shown(data.hx.currentUrl)],
    ["readHxTarget", shown(data.target)],
  ];
  return (
    <dl id={SHOW_HEADERS_ID} class='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm'>
      {rows.map(([label, value]) => (
        <>
          <dt class='font-mono text-xs text-muted-foreground'>{label}</dt>
          <dd class='font-mono text-xs break-all text-foreground'>{value}</dd>
        </>
      ))}
    </dl>
  );
};

/** Infinite scroll demo: the list loads its next page as its last row scrolls into view. @public */
export const InfiniteScrollSection: FC = () => (
  <CatalogPanel id='demo-infinite-scroll' title='Infinite Scroll' description='Scroll the list — its last row loads the next page via HTMX GET.'>
    <ul id={SHOW_FEED_ID} class='max-h-64 space-y-2 overflow-y-auto rounded-xl border border-border p-2'>
      <FeedFragment data={showcaseFeedPage(1)} />
    </ul>
    <CatalogNote>
      Uses <code>createInfiniteScrollAttrs()</code>, which swaps <code>beforeend</code> on <code>revealed</code>.
    </CatalogNote>
  </CatalogPanel>
);

/** Async dialog demo: each trigger opens the dialog and loads its body. @public */
export const AsyncDialogSection: FC = () => (
  <CatalogPanel id='demo-async-dialog' title='Async Dialog' description='Open a topic — the dialog opens at once and its body loads via HTMX GET.'>
    <div class='flex flex-wrap gap-3'>
      {DIALOG_TOPICS.map((topic) => (
        <Button
          key={topic}
          type='button'
          tone='neutral'
          appearance='outline'
          size='sm'
          {...createAsyncDialogTriggerAttrs({
            get: `${SHOWCASE_PATHS.api.dialog}?topic=${topic}`,
            target: `#${SHOW_DIALOG_BODY_ID}`,
            dialogId: SHOW_DIALOG_ID,
          })}>
          {topic}
        </Button>
      ))}
    </div>
    <Dialog id={SHOW_DIALOG_ID} titled class='max-w-sm'>
      <Dialog.Header>
        <Dialog.Title for={SHOW_DIALOG_ID} class='text-foreground'>
          Loaded on open
        </Dialog.Title>
        <Dialog.Close for={SHOW_DIALOG_ID} aria-label='Close dialog' shape='icon'>
          ×
        </Dialog.Close>
      </Dialog.Header>
      <Dialog.Content id={SHOW_DIALOG_BODY_ID} class='space-y-2' />
    </Dialog>
    <CatalogNote>
      Uses <code>createAsyncDialogTriggerAttrs()</code> on a plain button: its invoker command opens the dialog.
    </CatalogNote>
  </CatalogPanel>
);

/** Out-of-band demo: one response appends to a log and replaces a badge elsewhere on the page. @public */
export const OobSection: FC = () => (
  <CatalogPanel id='demo-oob' title='Out-of-band Swaps' description='Add an item — one response updates the log and the badge via HTMX GET.'>
    <div class='flex flex-wrap gap-3'>
      {OOB_ITEMS.map((item) => (
        <Button key={item} tone='neutral' appearance='outline' size='sm' hx-get={`${SHOWCASE_PATHS.api.oob}?item=${item}`} hx-swap='none'>
          {item}
        </Button>
      ))}
    </div>
    <span id={SHOW_OOB_BADGE_ID} class='text-sm text-muted-foreground'>
      Last added: none
    </span>
    <ul id={SHOW_OOB_LOG_ID} class='space-y-1 text-sm text-foreground' />
    <CatalogNote>
      Uses <code>createOobAppendAttrs()</code> for the log and <code>createOobSwapAttrs()</code> for the badge.
    </CatalogNote>
  </CatalogPanel>
);

/** Validation errors demo: the form answers 422 with every failed field, or 200 with a success banner. @public */
export const ValidationErrorsSection: FC = () => (
  <CatalogPanel
    id='demo-validation-errors'
    title='Validation Errors'
    description='Submit the form — a failed schema answers 422 with each message via HTMX GET.'>
    <form
      class='flex max-w-sm flex-col gap-3'
      novalidate={true}
      hx-get={SHOWCASE_PATHS.api.validateForm}
      hx-target={`#${SHOW_VALIDATE_FORM_ID}`}
      hx-swap='innerHTML'>
      <FormField class='gap-1.5'>
        <FormField.Label for='validate-form-name'>Name</FormField.Label>
        <Input id='validate-form-name' name='name' />
      </FormField>
      <FormField class='gap-1.5'>
        <FormField.Label for='validate-form-email'>Email</FormField.Label>
        <Input id='validate-form-email' type='email' name='email' placeholder='you@example.com' />
      </FormField>
      <Button type='submit' size='sm' class='self-start'>
        Check
      </Button>
    </form>
    <div id={SHOW_VALIDATE_FORM_ID} />
    <CatalogNote>
      Uses <code>renderValidationErrors()</code> and <code>renderSuccess()</code>.
    </CatalogNote>
  </CatalogPanel>
);

/** Response headers demo: each step pushes its URL and fires an event that a listener turns into a toast. @public */
export const ResponseHeadersSection: FC = () => (
  <CatalogPanel
    id='demo-response-headers'
    title='Response Headers'
    description='Choose a step — the response sets HX-Push-Url and HX-Trigger, and echoes the request’s HX headers.'>
    <div class='flex flex-wrap gap-3'>
      {HEADER_STEPS.map((step) => (
        <Button
          key={step}
          tone='neutral'
          appearance='outline'
          size='sm'
          hx-get={`${SHOWCASE_PATHS.api.headers}?step=${step}`}
          hx-target={`#${SHOW_HEADERS_ID}`}
          hx-swap='outerHTML'>
          Step {step}
        </Button>
      ))}
    </div>
    <HeadersFragment
      data={{ step: "1", hx: { enabled: false, boosted: false, source: "", target: "", requestType: "", currentUrl: "" }, target: "" }}
    />
    <span hidden hx-get={`${SHOWCASE_PATHS.api.toast}?type=info`} hx-trigger={`${SHOW_HEADERS_EVENT} from:body`} hx-swap='none' />
    <CatalogNote>
      Uses <code>createHxHeaders()</code> on the response, and <code>readHxRequest()</code> with <code>readHxTarget()</code> on the request.
    </CatalogNote>
  </CatalogPanel>
);
