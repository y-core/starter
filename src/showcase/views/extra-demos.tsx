/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { CoreIcon } from "@assets";
import type { FC } from "@y-core/forge/render/jsx";
import { ACTIVE_COMPOSITE_ITEM } from "@y-core/forge/ui/contracts";
import { Button, Collapsible, Form, Link } from "@y-core/forge/ui/core";
import type { FlashMessage } from "@y-core/forge/ui/server";
import { Flash, FlashOob, Resumable } from "@y-core/forge/ui/server";

import {
  NAV_DRAWER_CLOSE,
  NAV_DRAWER_LABEL,
  NAV_DRAWER_LINKS,
  NAV_DRAWER_REF,
  NAV_DRAWER_TRIGGER,
  ROVING_GROUP_LABEL,
  ROVING_GROUP_REF,
  ROVING_ITEM_ATTR,
  ROVING_ITEMS,
} from "../model/focus-demo-contract";
import type { RovingItem } from "../model/focus-demo-contract";
import {
  LAZY_DEMO_PENDING,
  LAZY_DEMO_REF,
  LAZY_DEMO_SCOPE,
  LAZY_DEMO_STATUS_REF,
  LAZY_RETRY_FAILURES,
  LAZY_RETRY_PENDING,
  LAZY_RETRY_REF,
  LAZY_RETRY_STATUS_REF,
} from "../model/lazy-contract";
import { SHOWCASE_PATHS } from "../model/paths";
import { SHOW_SCOPES } from "../model/scope-contract";
import { FLASH_REDIRECT } from "../model/showcase.content";
import {
  TRANSITION_BUTTON,
  TRANSITION_DEMO_SCOPE,
  TRANSITION_IDLE,
  TRANSITION_NOTE,
  TRANSITION_PANEL,
  TRANSITION_PANEL_REF,
  TRANSITION_STATUS_REF,
  TRANSITION_TOGGLE,
} from "../model/transition-contract";
import { CatalogGroup, CatalogNote, CatalogPurpose, CatalogSection } from "./catalog";

/** One message of each severity, so the section shows every variant `Flash` can emit. */
const FLASH_SAMPLE: FlashMessage[] = [
  { type: "success", title: "Saved", text: "Your changes are live." },
  { type: "info", text: "A build is running." },
  { type: "warning", text: "This key expires next week." },
  { type: "error", text: "Could not reach the server." },
];

const OOB_MARKUP = '<div hx-swap-oob="beforeend:#flash-container"> … </div>';

/** The Flash channel demo — server-pushed messages into the page's toast container. @internal */
export const FlashSection: FC<{ csrfToken?: string | undefined }> = ({ csrfToken }) => (
  <CatalogSection id='flash' title='Flash'>
    <CatalogNote>
      Flash is the server channel to the reader: <code>createFlash</code> writes the messages onto a signed, single-read cookie, and the next render
      hands them to <code>FlashContainer</code> — the fixed container at the bottom right of this page. It is visual, not a live region: it hands
      each message to <code>announce()</code>, which speaks it through the layout's <code>Announcer</code>. <code>FlashOob</code> swaps one message
      into that same container mid-page, with no reload.
    </CatalogNote>
    <Button tone='neutral' appearance='outline' size='sm' hx-get={`${SHOWCASE_PATHS.api.toast}?type=info`} hx-swap='none'>
      Flash a message
    </Button>
    <Form action={SHOWCASE_PATHS.api.flash} method='post' csrfToken={csrfToken}>
      <Button type='submit' tone='neutral' appearance='outline' size='sm'>
        {FLASH_REDIRECT.submit}
      </Button>
    </Form>
    <CatalogNote>
      Each message renders as a dismissible Toast that removes itself after five seconds. Below is exactly what the three server components emit,
      rendered inline so the markup is on the page rather than only described by it.
    </CatalogNote>
    <CatalogGroup title='Flash — the messages themselves'>
      <div class='relative flex flex-col gap-2'>
        <Flash messages={FLASH_SAMPLE} />
      </div>
    </CatalogGroup>
    <CatalogGroup title='FlashOob — one message, swapped into the live container'>
      <div hidden>
        <FlashOob messages={[{ type: "info", text: "Swapped in without a reload." }]} />
      </div>
      <pre class='overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs text-muted-foreground'>
        <code>{OOB_MARKUP}</code>
      </pre>
    </CatalogGroup>
  </CatalogSection>
);

/** The `registerLazyImport()` demo — a module held back until its anchor enters the viewport. @internal */
export const LazySection: FC = () => (
  <CatalogSection id='lazy' title='Lazy'>
    <Resumable name={LAZY_DEMO_SCOPE} class='w-full space-y-3'>
      <CatalogNote>
        <code>registerLazyImport()</code> holds a module back until its anchor is seen: the panel below names a <code>data-ref</code>, the scope
        observes it, and the module is fetched and evaluated the first time the panel enters the viewport. A rejected load is retried up to three
        times.
      </CatalogNote>
      <div data-ref={LAZY_DEMO_REF} class='flex min-h-24 w-full flex-col gap-3 rounded-xl border border-dashed border-border p-4'>
        <p data-ref={LAZY_DEMO_STATUS_REF} class='text-sm text-foreground'>
          {LAZY_DEMO_PENDING}
        </p>
      </div>
      <CatalogNote>
        The second anchor proves that last sentence rather than asserting it: its first {LAZY_RETRY_FAILURES} loads reject on purpose, its{" "}
        <code>onError</code> writes each attempt to the line below, and the third resolves.
      </CatalogNote>
      <div data-ref={LAZY_RETRY_REF} class='flex min-h-24 w-full flex-col gap-3 rounded-xl border border-dashed border-border p-4'>
        <p data-ref={LAZY_RETRY_STATUS_REF} class='text-sm text-foreground'>
          {LAZY_RETRY_PENDING}
        </p>
      </div>
    </Resumable>
  </CatalogSection>
);

/** The attributes that put one roving item in the ring state its `kind` names. */
function rovingItemState(kind: RovingItem["kind"]): Record<string, string | boolean> {
  if (kind === "initial") return { [ACTIVE_COMPOSITE_ITEM]: true };
  if (kind === "disabled") return { disabled: true };
  if (kind === "aria-disabled") return { "aria-disabled": "true" };
  return {};
}

/** The `mountRovingFocus` demo — one Tab stop over a vertical rail of items. @internal */
export const RovingFocusSection: FC = () => (
  <CatalogSection id='roving-focus' title='Roving focus'>
    <CatalogPurpose
      id='roving-focus'
      best='the composite is markup you render yourself, and no forge component draws it'
      instead={[{ when: "the items are a toolbar's buttons", id: "toolbar" }]}
    />
    <Resumable name={SHOW_SCOPES.rovingFocus} class='w-full space-y-3'>
      <CatalogNote>
        The rail below is one Tab stop: the arrows, Home and End and first-letter typeahead move within it, Sent is disabled and leaves the ring,
        and Archive is <code>aria-disabled</code> and stays in it.
      </CatalogNote>
      <div
        role='toolbar'
        aria-orientation='vertical'
        aria-label={ROVING_GROUP_LABEL}
        data-ref={ROVING_GROUP_REF}
        class='flex w-56 flex-col gap-1 rounded-xl border border-border p-2'>
        {ROVING_ITEMS.map((item) => (
          <Button
            tone='neutral'
            appearance='ghost'
            size='sm'
            class='justify-start'
            {...{ [ROVING_ITEM_ATTR]: true }}
            {...rovingItemState(item.kind)}>
            {item.label}
          </Button>
        ))}
      </div>
    </Resumable>
  </CatalogSection>
);

/** The `mountNavDrawer` demo — a disclosure that acts modal while it is open. @internal */
export const NavDrawerSection: FC = () => (
  <CatalogSection id='nav-drawer' title='Nav drawer'>
    <CatalogPurpose
      id='nav-drawer'
      best='an off-canvas panel is a disclosure that must act modal while it is open'
      instead={[
        { when: "the panel is a dialog a button opens", id: "drawer" },
        { when: "the panel is a site's navigation bar", id: "chrome-navbar" },
      ]}
    />
    <Resumable name={SHOW_SCOPES.navDrawer} class='w-full space-y-3'>
      <CatalogNote>
        Escape, the backdrop, Close or a link shuts the drawer; while it is open the page behind is inert and does not scroll, and Tab cycles inside
        it — the chrome navbar uses this only below <code>md</code>.
      </CatalogNote>
      <Collapsible data-ref={NAV_DRAWER_REF} class='w-full max-w-xs details-content:transition-none'>
        <Collapsible.Trigger icon={CoreIcon}>{NAV_DRAWER_TRIGGER}</Collapsible.Trigger>
        <div aria-hidden='true' data-on-click={NAV_DRAWER_CLOSE} class='fixed inset-0 z-50 bg-foreground/40' />
        <Collapsible.Content
          aria-label={NAV_DRAWER_LABEL}
          class='fixed inset-y-0 start-0 z-50 flex w-72 max-w-[85vw] flex-col gap-2 overflow-y-auto border-e border-border bg-background p-4 shadow-xl'>
          <Button tone='neutral' appearance='outline' size='sm' data-on-click={NAV_DRAWER_CLOSE}>
            Close
          </Button>
          {NAV_DRAWER_LINKS.map((link) => (
            <Link href={link.href} data-on-click={NAV_DRAWER_CLOSE}>
              {link.label}
            </Link>
          ))}
        </Collapsible.Content>
      </Collapsible>
    </Resumable>
  </CatalogSection>
);

/** The `registerAfterTransitions` demo — a status line that waits for a fade to settle. @internal */
export const AfterTransitionsSection: FC = () => (
  <CatalogSection id='after-transitions' title='registerAfterTransitions'>
    <Resumable name={TRANSITION_DEMO_SCOPE} class='w-full space-y-3'>
      <CatalogNote>{TRANSITION_NOTE}</CatalogNote>
      <div
        data-ref={TRANSITION_PANEL_REF}
        class='rounded-xl border border-border p-4 text-sm text-foreground data-faded:opacity-0 motion-safe:transition-opacity motion-safe:duration-500'>
        {TRANSITION_PANEL}
      </div>
      <Button tone='neutral' appearance='outline' size='sm' data-on-click={TRANSITION_TOGGLE}>
        {TRANSITION_BUTTON}
      </Button>
      <p data-ref={TRANSITION_STATUS_REF} class='text-sm text-muted-foreground'>
        {TRANSITION_IDLE}
      </p>
    </Resumable>
  </CatalogSection>
);
