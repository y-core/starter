import type { DialogTopic } from "./types";
import { EARLY_SECONDS, LATE_SECONDS, NARROW_TOLERANCE_SECONDS, WIDE_TOLERANCE_SECONDS } from "./web-bot-auth";
import { STALE_SENDER_LAG_MS } from "./webhooks";

/** The alert drawer's copy: a bottom sheet that interrupts for one decision. @internal */
export const ALERT_DRAWER = {
  trigger: "Discard draft",
  title: "Discard this draft?",
  description: "The draft has not been saved. Discarding it cannot be undone.",
  cancel: "Keep editing",
  confirm: "Discard",
} as const;

/** The alert dialog's copy: a modal that only Escape or a button closes. @internal */
export const ALERT_DIALOG = {
  trigger: "Delete project",
  title: "Delete this project?",
  description: "Every page and upload in it is deleted with it. A click on the backdrop does not close this dialog.",
  cancel: "Cancel",
  confirm: "Delete",
} as const;

/** The disabled tab's label and the panel it pairs with. @internal */
export const DISABLED_TAB = { label: "Archived", panel: "Archived projects are read-only, so this panel stays hidden." } as const;

/** The note above the tone-surface matrix. @internal */
export const TONE_SURFACE_NOTE =
  "resolveToneSurfaceClasses paints a surface in the same tone and appearance as resolveToneClasses, without the hover feedback, for a box the pointer cannot act on.";

/** The flash-after-redirect demo's copy: the form's button and the message the next page shows. @internal */
export const FLASH_REDIRECT = {
  submit: "Flash after a redirect",
  message: "Written by createFlash before the redirect, read once by this page.",
} as const;

/** The attachments page's copy: its heading, its two bands and the download link. @internal */
export const PDF_ATTACHMENTS = {
  title: "PDF attachments",
  lede: "The invoice PDF carries its own JSON data as an attached file. This page renders that PDF and reads the file back out of it in the same request.",
  download: "Download the invoice with its data attached",
  file: {
    title: "The attached file",
    description: "What readPdfAttachments found embedded in the PDF.",
    labels: { name: "Name", mime: "Type", relationship: "Relationship", modified: "Modified", size: "Size" },
  },
  invoice: {
    title: "The data it carries",
    description: "The attached JSON, parsed against the invoice schema before this page renders it.",
    labels: { number: "Invoice", billedTo: "Billed to", issuedOn: "Issued", total: "Total due" },
    columns: { item: "Item", quantity: "Qty", unit: "Unit price", amount: "Amount" },
    table: "Line items",
  },
} as const;

/** The KV cache page's copy: its heading, the outcome it names, and the notice an unbound namespace shows. @internal */
export const KV_CACHE = {
  title: "KV cache",
  lede: "getOrSet reads one key from the SHOWCASE_KV namespace and runs its factory only on a miss, writing the result under a TTL. Reload within the TTL for a hit.",
  panel: { title: "The cached stamp", description: "Written by the factory on a miss and read back unchanged on every hit until it expires." },
  labels: { outcome: "Outcome", cachedAt: "Cached at", age: "Age", expiresAt: "Expires at" },
  outcomes: { hit: "Hit", miss: "Miss" },
  unbound: {
    title: "SHOWCASE_KV is not bound",
    description: "resolveKVStore answered no store, so nothing was cached. Bind the namespace in wrangler.jsonc to see getOrSet hit and miss.",
  },
} as const;

/** The R2 objects page's copy: its heading, the stored object's facts and the download link. @internal */
export const R2_OBJECTS = {
  title: "R2 objects",
  lede: "The button writes a text object of its own to the SHOWCASE_BUCKET bucket under a key the server chooses. This page only reads it, signing a fresh expiring link with createSignedObjectUrl; the download route verifies the link before serveObject sends the object as an attachment.",
  panel: { title: "The stored object", description: "Read with head on every visit; the link is signed anew each time, which writes nothing." },
  labels: { key: "Key", size: "Size", expiresAt: "Link expires at" },
  download: "Download the object",
  write: "Write the object",
  empty: { title: "No object yet", description: "SHOWCASE_BUCKET holds no showcase object. Write one to see its facts and a signed link to it." },
} as const;

/** The D1 queries page's copy: its heading, the board, the note form, the SQL text of its key query and row loader, and the notices a call can leave. @internal */
export const D1_QUERIES = {
  title: "D1 queries",
  lede: "Notes live in showcase_notes, a table this slice owns. A write files one row under a uuidv7 id in a guarded batch; a read takes a topic's newest ids through the topic index, then loads every row in one statement with createRowLoader.",
  topics: "Topic",
  board: { title: "Newest notes", description: "Each note shows its uuidv7 id; ordering by id is ordering by creation." },
  empty: "No notes in this topic yet.",
  form: { topic: "Topic", body: "Note", submit: "Add the note" },
  queries: {
    title: "The two reads",
    description: "Built with sql, which binds every value as a parameter. The second runs once however many ids the first returned.",
    list: "Key query",
    load: "Row loader",
  },
  duplicate: { title: "Already on the board", description: "That note is already in this topic, so requireRowsWritten rolled the batch back." },
  failed: { title: "The database call failed", description: "classifyD1Error classified the failure as" },
} as const;

/** The context page's copy: its heading, the facts its handler read, and the logged records. @internal */
export const CONTEXT_LOGGING = {
  title: "Context & logging",
  lede: "The route's own middleware sets a createContextVar variable and swaps in a request logger whose channel keeps this request's records in memory. The handler reads the variable and matchedRoutePattern, logs one record carrying a demo email, and shows what the channel received after redaction.",
  panel: { title: "Read in the handler", description: "The pattern stays the same whether or not the optional segment is present." },
  labels: { pattern: "Route pattern", sample: "Sample segment", stamp: "Context variable" },
  noSample: "None",
  records: {
    title: "Logged records",
    description: "Written to a channel created for this request; the email field is masked before any channel sees it.",
  },
} as const;

/** The signing page's copy: its heading, then each primitive's panel and the rows it shows. @internal */
export const SIGNING = {
  title: "Signing and sealing",
  lede: "Every result below is computed on the server for this request, and each primitive is shown with the verdicts it reaches: succeeding where it can, then refusing.",
  sealing: {
    title: "At-rest sealing",
    description:
      "sealAtRest encrypts a value bound to its purpose and its row; openAtRest refuses a frame that was altered or read as another row.",
    labels: {
      sample: "Sample value",
      keyId: "Sealed under key",
      sealedBytes: "Sealed frame",
      opened: "Opened",
      tampered: "One byte changed",
      otherRow: "Opened as row-2",
      truncatedKeyId: "Key id of a truncated frame",
    },
  },
  signing: {
    title: "Value signing",
    description:
      "signKeyRingValue signs a value under one purpose; verifyKeyRingValue answers forged when the value it is checked against has changed.",
    labels: { value: "Signed value", signature: "Signature", verified: "Same value", tampered: "Value changed to invite:43" },
  },
  pseudonym: {
    title: "Pseudonyms",
    description: "derivePseudonym gives a keyed stand-in for an id that a log can carry: the same under one purpose, unrelated under another.",
    labels: {
      value: "User id",
      purpose: "Purpose",
      pseudonym: "Pseudonym",
      stable: "Derived again",
      otherPurpose: "Another purpose",
      otherPseudonym: "Under another purpose",
    },
    stable: { true: "Same pseudonym", false: "Different pseudonym" },
  },
  webhook: {
    title: "Webhook signing",
    description: "createWebhookSigning signs a body with Standard Webhooks headers, then verifies the request carrying them.",
    labels: {
      id: "webhook-id",
      timestamp: "webhook-timestamp",
      signature: "webhook-signature",
      verified: "As signed",
      verifiedBody: "Verified body",
      tamperedBody: "Body changed",
      stale: `Signed ${STALE_SENDER_LAG_MS / 60_000} minutes ago`,
      missingHeader: "Signature header removed",
    },
    unset: {
      title: "SHOWCASE_WEBHOOK_SECRET is not set",
      description: "The secret is optional, so the page renders without it. Set it to see a webhook signed and verified.",
    },
  },
  webBotAuth: {
    title: "Web Bot Auth",
    description:
      "verifyWebBotAuth judges each signature label's validity window against the clock, within toleranceSeconds of skew, before it looks up the agent's key. No key resolves here, so a label inside its window stops at unknown-key.",
    labels: {
      agent: "Signature-Agent",
      tolerances: "Tolerances",
      lateWide: `Expired ${LATE_SECONDS / 60} minutes ago, ${WIDE_TOLERANCE_SECONDS} s tolerance`,
      lateNarrow: `Expired ${LATE_SECONDS / 60} minutes ago, ${NARROW_TOLERANCE_SECONDS} s tolerance`,
      early: `Created ${EARLY_SECONDS / 60} minutes from now`,
      inverted: "Expires before it was created",
    },
  },
  none: "None",
} as const;

/** The async dialog's body for each topic, which the dialog route loads when the dialog opens. @internal */
export const HTMX_DIALOG_COPY: Readonly<Record<DialogTopic, { title: string; body: string }>> = {
  swap: {
    title: "Swapped in on open",
    body: "The trigger opened this dialog natively while htmx fetched the body, so the dialog shows before its content arrives.",
  },
  trigger: {
    title: "One button, two jobs",
    body: "createAsyncDialogTriggerAttrs adds the hx-get and the target that load this body, and the command and ARIA popup attributes that open the modal.",
  },
  target: {
    title: "Only the body changes",
    body: "The response replaces the body element's contents, so the dialog's heading and close button stay where they are.",
  },
};

/** The QR code demo's sample: the URL it encodes and the name it is announced by. @internal */
export const QR_CODE_SAMPLE = { value: "https://example.com/showcase/ui", label: "QR code for https://example.com/showcase/ui" } as const;

/** The copy demo's sample: the text written to the clipboard, and the second button's own label and spoken outcome. @internal */
export const COPY_SAMPLE = { value: "bun add @y-core/forge", label: "Copy command", copied: "Command copied" } as const;

/** The download demo's sample: the file it saves. @internal */
export const DOWNLOAD_SAMPLE = {
  filename: "showcase-sample.txt",
  value: "Saved by DownloadButton from a blob: URL, with no server round trip.\n",
} as const;
