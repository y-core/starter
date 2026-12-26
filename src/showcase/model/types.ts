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

export interface ShowcaseData {
  turnstile: TurnstileDemoOptions;
  flash?: FlashMessage[] | undefined;
  csrfToken?: string | undefined;
}

export interface CustomizeData {
  dials: DialValues;
}

export interface OutputTarget {
  readonly id: string;
  readonly label: string;
  /** Spoken once the text is on the clipboard, never the button's accessible name. */
  readonly copied: string;
  readonly failed: string;
}

export interface DialCopy {
  /** Contains {@link short}, ignoring case. */
  readonly label: string;
  /** Printed once per row; `null` stands the dial alone. */
  readonly group: string | null;
  readonly short: string;
}

export type CustomizeDial = Dial & DialCopy;

export interface ScaleRow {
  readonly id: string;
  readonly family: ScaleFamily;
  readonly mode: Mode;
  readonly label: string;
}

export interface StepSegment {
  readonly label: string;
  readonly span: number;
}

export type PreviewData = v.InferOutput<typeof PreviewQuerySchema>;

export interface ValidateData {
  email: string;
  valid: boolean;
}

export interface SearchData {
  results: readonly string[];
}

export interface TableRow {
  id: number;
  name: string;
  category: string;
}

export interface PaginateData {
  page: number;
  pages: number;
  rows: readonly TableRow[];
  previous: number | null;
  next: number | null;
}

export type DependentCategory = (typeof DEPENDENT_CATEGORIES)[number];

export interface DependentData {
  category: DependentCategory;
  items: readonly string[];
}

export type ToastData = v.InferOutput<typeof ToastQuerySchema>;

export interface FeedData {
  page: number;
  items: readonly string[];
  next: number | null;
}

export type DialogTopic = (typeof DIALOG_TOPICS)[number];

export interface DialogData {
  topic: DialogTopic;
  title: string;
  body: string;
}

export type OobData = v.InferOutput<typeof OobQuerySchema>;

/** In schema order; empty when the form passed. */
export interface ValidateFormData {
  errors: readonly string[];
}

export interface HeadersData {
  step: (typeof HEADER_STEPS)[number];
  hx: HxRequest;
  target: string;
}

export interface TurnstileTestKey {
  id: string;
  siteKey: string;
  label: string;
  note: string;
}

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

export type TurnstileVerdict = { kind: "verified" } | { kind: "rejected"; guard: string; reason: TurnstileFailure } | { kind: "unconfigured" };

/** Lowercased page names, mapped to their hrefs. */
export type WikiPages = Readonly<Record<string, string>>;

export interface MarkdownDemoData {
  source: string;
  preview: SafeHtml;
  tasks: ShowcaseTaskList;
  pages: WikiPages;
}

export interface ShowcaseTaskList {
  source: string;
  rendering: SafeHtml;
  done: number;
  total: number;
}

interface InvoiceLine {
  description: string;
  quantity: number;
  unitCents: number;
}

export interface Invoice {
  number: string;
  issuedOn: string;
  billedTo: string;
  issuer: PdfLetterhead;
  lines: readonly InvoiceLine[];
}

export interface InvoiceSummary extends Omit<Invoice, "lines"> {
  lines: readonly (InvoiceLine & { amountCents: number })[];
  totalCents: number;
}

export interface AttachedInvoice {
  file: { name: string; mime: string; relationship: PdfAttachmentRelationship; modified: Date; size: number };
  invoice: InvoiceSummary;
}

export interface ReportSection {
  heading: string;
  paragraphs: readonly string[];
  subsections: readonly { heading: string; paragraphs: readonly string[] }[];
}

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

export interface ReportArtwork {
  mark: PdfArtwork;
  chart: PdfImage;
}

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

/** Both times are in epoch milliseconds. */
export interface KvCacheStamp {
  cachedAt: number;
  expiresAt: number;
}

export type KvCacheReading = { bound: false } | { bound: true; outcome: "hit" | "miss"; stamp: KvCacheStamp; ageSeconds: number };

export type KvCachePageData = { failed: true } | { failed: false; reading: KvCacheReading };

/** `expiresAt` is in epoch milliseconds. */
export type R2ObjectReading = { stored: false } | { stored: true; key: string; size: number; link: string; expiresAt: number };

export type R2ObjectsPageData = { csrfToken: string } & ({ failed: true } | { failed: false; reading: R2ObjectReading });

export interface ContextReading {
  pattern: string;
  sample: string | undefined;
  stamp: string;
  records: readonly LogRecord[];
}

export interface WebhookDemo {
  id: string;
  headers: WebhookSignatureHeaders;
  verified: "verified" | WebhookRefusal;
  verifiedBody: string | null;
  tamperedBody: "verified" | WebhookRefusal;
  stale: "verified" | WebhookRefusal;
  missingHeader: "verified" | WebhookRefusal;
}

export type WebBotAuthVerdict = "verified" | WebBotAuthUnverifiedReason | WebBotAuthInvalidReason;

export interface WebBotAuthDemo {
  agent: string;
  wideTolerance: number;
  narrowTolerance: number;
  lateWide: WebBotAuthVerdict;
  lateNarrow: WebBotAuthVerdict;
  early: WebBotAuthVerdict;
  inverted: WebBotAuthVerdict;
}

/** `webhook` is `null` while `SHOWCASE_WEBHOOK_SECRET` is unset. */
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

export type NoteTopic = (typeof NOTE_TOPICS)[number];

export type NoteInput = v.InferOutput<typeof NoteFormSchema>;

export interface ShowcaseNoteRow {
  id: string;
  topic: string;
  body: string;
  created_at: number;
}

/** `id` is a uuidv7, and `createdAt` is in epoch milliseconds. */
export interface ShowcaseNote {
  id: string;
  topic: NoteTopic;
  body: string;
  createdAt: number;
}

export type NotesNotice = { reason: "duplicate" } | { reason: "failed"; kind: D1FailureKind };

export interface NotesBoardData {
  topic: NoteTopic;
  notes: readonly ShowcaseNote[];
  notice?: NotesNotice | undefined;
}

export interface NotesPageData extends NotesBoardData {
  writeHref: string;
  csrfToken: string;
  queries: { list: string; load: string };
}
