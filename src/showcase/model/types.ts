import type { AtRestRefusal, KeyRingVerdict } from "@y-core/forge/crypto/keyring";
import type { TurnstileFailure } from "@y-core/forge/form";
import type { SafeHtml } from "@y-core/forge/html";
import type { LogRecord } from "@y-core/forge/logging";
import type { HxRequest } from "@y-core/forge/render/htmx";
import type {
  PdfArtwork,
  PdfAttachmentRelationship,
  PdfCell,
  PdfField,
  PdfImage,
  PdfInkName,
  PdfLetterhead,
  PdfTick,
} from "@y-core/forge/render/pdf";
import type { WebBotAuthInvalidReason, WebBotAuthUnverifiedReason, WebhookRefusal, WebhookSignatureHeaders } from "@y-core/forge/security";
import type { D1FailureKind } from "@y-core/forge/storage/db";
import type { Dial, DialValues, Mode, ScaleFamily } from "@y-core/forge/ui/contracts/theme";
import type { FlashMessage } from "@y-core/forge/ui/server";
import type { v } from "@y-core/forge/validation";

import type { DEPENDENT_CATEGORIES, DIALOG_TOPICS, HEADER_STEPS, OobQuerySchema, PreviewQuerySchema, ToastQuerySchema } from "./fragments";
import type { NOTE_TOPICS, NoteFormSchema } from "./notes";
import type { CHALLENGES, LANGUAGES, LOADS, SIZES, TURNSTILE_APPEARANCES } from "./turnstile";

/** The signal fields the bound-control band renders and resumes. @internal */
export interface ControlsDemoState {
  text: string;
  email: string;
  unit: string;
  precision: string;
  level: number;
  zoom: number;
  enabled: boolean;
  notifications: boolean;
  notes: string;
  summary: string;
  align: string;
  weight: string;
  mirror: string;
  count: number;
  bold: boolean;
  plan: string;
  toppings: string[];
  avatar: string;
  code: string;
  pin: string;
}

/** What a catalog page renders from. @public */
export interface ShowcaseData {
  turnstile: TurnstileDemoOptions;
  flash?: FlashMessage[] | undefined;
  csrfToken?: string | undefined;
}

/** What the theme customizer renders from — the URL's dials, and nothing else. @public */
export interface CustomizeData {
  dials: DialValues;
}

/** One output the theme customizer hands you: its id, and what the copy button beside it says and speaks. @public */
export interface OutputTarget {
  readonly id: string;
  readonly label: string;
  /** Spoken once the text is on the clipboard, never the button's accessible name. */
  readonly copied: string;
  readonly failed: string;
}

/** What one theme customizer dial is called on the page. @public */
export interface DialCopy {
  /** The dial's full name; contains {@link short}, ignoring case. */
  readonly label: string;
  /** The family this dial belongs to, printed once per row, or `null` to stand alone. */
  readonly group: string | null;
  /** The part of {@link label} drawn beside the control, once the family has been printed. */
  readonly short: string;
}

/** A forge dial with the copy the theme customizer renders it under. @public */
export type CustomizeDial = Dial & DialCopy;

/** One row of the theme customizer's scale preview: a generated scale on the surface it belongs to. @public */
export interface ScaleRow {
  readonly id: string;
  readonly family: ScaleFamily;
  readonly mode: Mode;
  readonly label: string;
}

/** One band of a scale's steps in the theme customizer's preview, `span` steps wide. @public */
export interface StepSegment {
  readonly label: string;
  readonly span: number;
}

/** @public */
export type PreviewData = v.InferOutput<typeof PreviewQuerySchema>;

/** @public */
export interface ValidateData {
  email: string;
  valid: boolean;
}

/** The components the live search matched, in corpus order. @public */
export interface SearchData {
  results: readonly string[];
}

/** One row of the paginated table. @public */
export interface TableRow {
  id: number;
  name: string;
  category: string;
}

/** One page of the paginated table: its rows, the page count, and the pages either side or null at an end. @public */
export interface PaginateData {
  page: number;
  pages: number;
  rows: readonly TableRow[];
  previous: number | null;
  next: number | null;
}

/** @public */
export type DependentCategory = (typeof DEPENDENT_CATEGORIES)[number];

/** The dependent select's category and the items it lists. @public */
export interface DependentData {
  category: DependentCategory;
  items: readonly string[];
}

/** @public */
export type ToastData = v.InferOutput<typeof ToastQuerySchema>;

/** One page of the infinite list: its rows, and the page after it or null on the last. @public */
export interface FeedData {
  page: number;
  items: readonly string[];
  next: number | null;
}

/** @public */
export type DialogTopic = (typeof DIALOG_TOPICS)[number];

/** The body the async dialog loads for one topic. @public */
export interface DialogData {
  topic: DialogTopic;
  title: string;
  body: string;
}

/** @public */
export type OobData = v.InferOutput<typeof OobQuerySchema>;

/** What the validation-errors form failed on, in schema order; empty when it passed. @public */
export interface ValidateFormData {
  errors: readonly string[];
}

/** The step the response-headers demo answered, and the `HX-*` headers its request carried. @public */
export interface HeadersData {
  step: (typeof HEADER_STEPS)[number];
  hx: HxRequest;
  target: string;
}

/** One of Cloudflare's published dummy sitekeys, which is all this page ever renders. @public */
export interface TurnstileTestKey {
  id: string;
  siteKey: string;
  label: string;
  note: string;
}

/** Every prop the playground drives, read from the query string. @public */
export interface TurnstileDemoOptions {
  key: string;
  size: (typeof SIZES)[number];
  load: (typeof LOADS)[number];
  challenge: (typeof CHALLENGES)[number];
  appearance: (typeof TURNSTILE_APPEARANCES)[number];
  action: string;
  cData: string;
  language: (typeof LANGUAGES)[number];
  tabindex: number | null;
}

/** How the verify round trip ended: the pipeline's own verdict, not the widget's. @public */
export type TurnstileVerdict = { kind: "verified" } | { kind: "rejected"; guard: string; reason: TurnstileFailure } | { kind: "unconfigured" };

/** Showcase page names a wiki link may resolve to, lowercased, mapped to their hrefs. @public */
export type WikiPages = Readonly<Record<string, string>>;

/** What the markdown page renders from: the editor's source and its server-rendered preview. @public */
export interface MarkdownDemoData {
  source: string;
  preview: SafeHtml;
  tasks: ShowcaseTaskList;
  pages: WikiPages;
}

/** A task list's source, its rendering with each box a form field, and how many of its boxes are ticked. @public */
export interface ShowcaseTaskList {
  source: string;
  rendering: SafeHtml;
  done: number;
  total: number;
}

/** One billed item, priced in whole cents. @public */
export interface InvoiceLine {
  description: string;
  quantity: number;
  unitCents: number;
}

/** An invoice as issued, before any amount is computed from its lines. @public */
export interface Invoice {
  number: string;
  issuedOn: string;
  billedTo: string;
  issuer: PdfLetterhead;
  lines: readonly InvoiceLine[];
}

/** An invoice with each line's amount and the total due computed, which is what the PDF renders from. @public */
export interface InvoiceSummary extends Omit<Invoice, "lines"> {
  lines: readonly (InvoiceLine & { amountCents: number })[];
  totalCents: number;
}

/** An invoice read back out of a PDF's data attachment, beside what the attached file says of itself. @public */
export interface AttachedInvoice {
  file: { name: string; mime: string; relationship: PdfAttachmentRelationship; modified: Date; size: number };
  invoice: InvoiceSummary;
}

/** One headed part of the showcase report, with the paragraphs under its head and its sub-sections. @public */
export interface ReportSection {
  heading: string;
  paragraphs: readonly string[];
  subsections: readonly { heading: string; paragraphs: readonly string[] }[];
}

/** The showcase report as written, before any artwork is attached to it. @public */
export interface Report {
  title: string;
  subject: string;
  keywords: string;
  issuer: PdfLetterhead;
  inks: Readonly<Partial<Record<PdfInkName, string>>>;
  source: { label: string; uri: string };
  callout: string;
  figures: readonly { renderer: string; median: string; pages: string }[];
  sections: readonly ReportSection[];
}

/** The built artwork the report draws: its letterhead mark and its chart. @public */
export interface ReportArtwork {
  mark: PdfArtwork;
  chart: PdfImage;
}

/** The showcase agreement as written, which its PDF sets as clauses, ticks, options and a signed schedule. @public */
export interface Agreement {
  title: string;
  reference: string;
  author: string;
  subject: string;
  keywords: string;
  parties: readonly PdfField[];
  clauses: readonly { heading: string; paragraphs: readonly string[] }[];
  undertakings: readonly PdfTick[];
  choices: readonly { label: string; options: readonly PdfTick[] }[];
  schedule: { heading: string; paragraphs: readonly string[] };
  signatures: readonly PdfCell[];
}

/** What the KV cache page stores: when its factory ran, and when the TTL it was written under lapses, in epoch milliseconds. @public */
export interface KvCacheStamp {
  cachedAt: number;
  expiresAt: number;
}

/** One read of the KV cache page's stamp: a hit or a miss and the stamp's age, or that `SHOWCASE_KV` is not bound. @public */
export type KvCacheReading = { bound: false } | { bound: true; outcome: "hit" | "miss"; stamp: KvCacheStamp; ageSeconds: number };

/** One read of the R2 objects page's object: its facts and a freshly signed link, `expiresAt` in epoch milliseconds, or that none is stored yet. @public */
export type R2ObjectReading = { stored: false } | { stored: true; key: string; size: number; link: string; expiresAt: number };

/** What the context page's handler read: the matched pattern, its optional segment, the middleware's value and the logger's redacted records. @public */
export interface ContextReading {
  pattern: string;
  sample: string | undefined;
  stamp: string;
  records: readonly LogRecord[];
}

/** The webhook panel's results: the signed headers, and the verdict on the request as signed and on each altered copy. @public */
export interface WebhookDemo {
  id: string;
  headers: WebhookSignatureHeaders;
  verified: "verified" | WebhookRefusal;
  verifiedBody: string | null;
  tamperedBody: "verified" | WebhookRefusal;
  stale: "verified" | WebhookRefusal;
  missingHeader: "verified" | WebhookRefusal;
}

/** What `verifyWebBotAuth` decided for one signature label: verified, or the reason it was not. @public */
export type WebBotAuthVerdict = "verified" | WebBotAuthUnverifiedReason | WebBotAuthInvalidReason;

/** The Web Bot Auth panel's results: one agent's labels judged under a wide and a narrow clock tolerance. @public */
export interface WebBotAuthDemo {
  agent: string;
  wideTolerance: number;
  narrowTolerance: number;
  lateWide: WebBotAuthVerdict;
  lateNarrow: WebBotAuthVerdict;
  early: WebBotAuthVerdict;
  inverted: WebBotAuthVerdict;
}

/** What the signing page renders: each keyring and webhook primitive's success beside its refusals, the webhook `null` while its secret is unset. @public */
export interface SigningDemo {
  sealing: {
    sample: string;
    keyId: string;
    sealedBytes: number;
    opened: string;
    tampered: AtRestRefusal | "opened";
    otherRow: AtRestRefusal | "opened";
    truncatedKeyId: string | null;
  };
  signing: { value: string; signature: string; verified: KeyRingVerdict; tampered: KeyRingVerdict };
  pseudonym: { value: string; purpose: string; pseudonym: string; stable: boolean; otherPurpose: string; otherPseudonym: string };
  webhook: WebhookDemo | null;
  webBotAuth: WebBotAuthDemo;
}

/** A topic a D1 queries note is filed under. @public */
export type NoteTopic = (typeof NOTE_TOPICS)[number];

/** A validated note submission. @public */
export type NoteInput = v.InferOutput<typeof NoteFormSchema>;

/** A `showcase_notes` row as D1 returns it. @public */
export interface ShowcaseNoteRow {
  id: string;
  topic: string;
  body: string;
  created_at: number;
}

/** One note on the D1 queries board, keyed by its uuidv7 id, `createdAt` in epoch milliseconds. @public */
export interface ShowcaseNote {
  id: string;
  topic: NoteTopic;
  body: string;
  createdAt: number;
}

/** Why the board shows a notice: a write refused as a duplicate, or a D1 call that failed, by the kind it was classified as. @public */
export type NotesNotice = { reason: "duplicate" } | { reason: "failed"; kind: D1FailureKind };

/** What the D1 queries board renders: a topic's newest notes, and the notice the last call left. @public */
export interface NotesBoardData {
  topic: NoteTopic;
  notes: readonly ShowcaseNote[];
  notice?: NotesNotice | undefined;
}

/** What the D1 queries page renders: the board, the form posting to `writeHref`, and the SQL text of its key query and row loader. @public */
export interface NotesPageData extends NotesBoardData {
  writeHref: string;
  csrfToken: string;
  queries: { list: string; load: string };
}
