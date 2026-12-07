/** The callout kinds the showcase dialect reads, shared by the server renderer and the CodeMirror viewport. @internal */
export const CALLOUT_KINDS = ["note", "tip", "warning"] as const;

/** The `data-ref` of the editor pane `registerLazyImport()` observes before importing CodeMirror. @internal */
export const MARKDOWN_VIEWPORT_REF = "markdown-viewport";

/** The `data-ref` of the element that scrolls the viewport. @internal */
export const MARKDOWN_VIEWPORT_SCROLLER_REF = "markdown-viewport-scroller";

/** The `data-ref` of the empty element the viewport mounts into. @internal */
export const MARKDOWN_VIEWPORT_HOST_REF = "markdown-viewport-host";

/** The `data-ref` of the textarea that edits before CodeMirror arrives and posts to the viewer after. @internal */
export const MARKDOWN_VIEWPORT_SOURCE_REF = "markdown-viewport-source";

/** The `data-ref` of the toggle that styles the viewport's markdown when pressed and shows it raw when not. @internal */
export const MARKDOWN_VIEWPORT_STYLED_REF = "markdown-viewport-styled";

/** The `data-ref` of the toggle that swaps the editor for the dialect's read-only HTML while pressed. @internal */
export const MARKDOWN_VIEWPORT_HTML_REF = "markdown-viewport-html";

/** The `data-ref` of the status the editor's autosave writes each save to. @internal */
export const MARKDOWN_VIEWPORT_SAVED_REF = "markdown-viewport-saved";

/** The attribute carrying the page map the editor resolves wiki links against, as JSON. @internal */
export const MARKDOWN_VIEWPORT_PAGES_ATTR = "data-wiki-pages";
