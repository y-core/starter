import { mountMarkdownTextarea } from "@y-core/forge/render/markdown/editor/textarea/client";
import {
  registerAfterTransitions,
  announce,
  bindAttr,
  bindControls,
  bindText,
  createComputed,
  createEffect,
  findElementInTree,
  registerLazyImport,
  mountCarouselDots,
  mountNavDrawer,
  mountRovingFocus,
  mountScrollSpy,
  openPopoverAt,
  readOwnerDocument,
  readOwnerWindow,
  registerScope,
  resumeScope,
} from "@y-core/forge/ui/client";
import type { SignalRecord } from "@y-core/forge/ui/client";
import { NAVBAR_FILTERS_EVENT, NAVBAR_SCOPE } from "@y-core/forge/ui/contracts";
import {
  buildTheme,
  COPY_ACTION,
  COPY_CONFIRM_MS,
  COPY_LABEL_ATTR,
  COPY_SCOPE,
  COPY_TARGET_ATTR,
  COPY_TARGETS,
  CUSTOMISE_SCOPE,
  DIALS,
  formatDialQuery,
  HEX_ATTR,
  listLiveRatios,
  matchPreset,
  PRESET_ACTION,
  PRESET_CUSTOM,
  PRESET_FIELDS,
  RADIUS_PROPERTY,
  SCALE_ROW_ATTR,
  SCALE_ROWS,
  SCHEME_PRESETS,
  listScaleVars,
  formatSchemeCss,
  listShapeVars,
} from "@y-core/forge/ui/contracts/theme";
import type { DialValues } from "@y-core/forge/ui/contracts/theme";

import { CONTROLS_DEMO_SCOPE, controlsReadout } from "../model/controls-demo-contract";
import {
  NAV_DRAWER_CLOSE,
  NAV_DRAWER_PANEL,
  NAV_DRAWER_QUERY,
  NAV_DRAWER_REF,
  ROVING_GROUP_REF,
  ROVING_ITEM_SELECTOR,
} from "../model/focus-demo-contract";
import {
  LAZY_DEMO_REF,
  LAZY_DEMO_SCOPE,
  LAZY_RETRY_FAILURES,
  LAZY_RETRY_REF,
  LAZY_RETRY_STATUS_REF,
  lazyRetryAttempt,
} from "../model/lazy-contract";
import { MARKDOWN_VIEWPORT_REF } from "../model/markdown-contract";
import { SHOW_SCOPES } from "../model/scope-contract";
import { TOAST_CYCLE_GAP, TOAST_CYCLE_SCOPE } from "../model/toast-contract";
import {
  TRANSITION_DEMO_SCOPE,
  TRANSITION_FADED_ATTR,
  TRANSITION_PANEL_REF,
  TRANSITION_RUNNING,
  TRANSITION_SETTLED_IN,
  TRANSITION_SETTLED_OUT,
  TRANSITION_STATUS_REF,
  TRANSITION_TOGGLE,
} from "../model/transition-contract";

/** A `<select>` reduced to the one member this page reads and writes. */
type ValueControl = Element & { value?: string | undefined };

// Eager: `contextmenu` is not a delegated `SCOPE_EVENT`, so there is no `data-on-*` in the markup
// for a lazy scope to resume on.
registerScope(SHOW_SCOPES.contextMenu, {
  eager: true,
  setup: ({ root, state }) => {
    const popup = findElementInTree(root, String(state.target?.value ?? ""));
    if (!popup) return;
    const onContextMenu = (event: Event) => {
      event.preventDefault();
      const { clientX, clientY, buttons } = event as MouseEvent;
      // A keyboard-raised `contextmenu` reports no buttons and is followed by no release, so it must
      // not wait for one.
      openPopoverAt(popup, clientX, clientY, { afterPointerUp: buttons !== 0 });
    };
    root.addEventListener("contextmenu", onContextMenu);
    return () => root.removeEventListener("contextmenu", onContextMenu);
  },
});

// Eager: the keys are bound before the first keystroke, and a textarea stamps no `data-on-*` for a lazy
// scope to resume on.
registerScope(SHOW_SCOPES.markdown, { eager: true, setup: ({ root }) => mountMarkdownTextarea(root) });

// Eager because `registerLazyImport` owns the waiting: CodeMirror is imported only once the editor pane is first seen.
registerScope(SHOW_SCOPES.markdownViewport, {
  eager: true,
  setup: ({ root }) => {
    let unmount: (() => void) | undefined;
    const stop = registerLazyImport({
      ref: MARKDOWN_VIEWPORT_REF,
      within: root,
      load: () => import("./markdown-viewport"),
      init: (mod, el) => {
        unmount = mod.mountShowcaseViewport(el);
      },
    });
    return () => {
      stop();
      unmount?.();
    };
  },
});

registerScope(SHOW_SCOPES.toc, { eager: true, setup: ({ root }) => mountScrollSpy({ root }) });

// Eager, and a demo device rather than a `Toast` behaviour — `model/toast-contract.ts` says why.
registerScope(TOAST_CYCLE_SCOPE, {
  eager: true,
  setup: ({ root }) => {
    const container = root.querySelector<HTMLElement>("[data-slot~='toast-container']");
    const toast = container?.querySelector<HTMLElement>("[data-slot~='toast']");
    if (!container || !toast) return;

    const win = readOwnerWindow(root);
    const observerCtor = (win as Window & { MutationObserver?: typeof MutationObserver | undefined }).MutationObserver;
    if (typeof observerCtor !== "function") return;

    // Cloned before the first cycle removes it: the node itself is what the toast scope deletes, and
    // a template read afterwards would have nothing to read.
    const template = toast.cloneNode(true) as HTMLElement;
    let pending = 0;

    const refill = () => {
      pending = 0;
      const fresh = template.cloneNode(true) as HTMLElement;
      container.appendChild(fresh);
      // The clone carries `data-scope="toast"` but was never in the page when `resume()` ran, so its
      // own duration timer only starts if this says so.
      resumeScope(fresh);
    };

    const observer = new observerCtor(() => {
      if (pending !== 0 || container.querySelector("[data-slot~='toast']")) return;
      pending = win.setTimeout(refill, TOAST_CYCLE_GAP);
    });
    observer.observe(container, { childList: true });

    return () => {
      observer.disconnect();
      win.clearTimeout(pending);
    };
  },
});

// Eager: the dots must already follow the strip when the reader presses the first one — there is no
// earlier interaction for a lazy scope to resume on.
registerScope(SHOW_SCOPES.carousel, {
  eager: true,
  setup: ({ root }) => {
    const dots = root.querySelector("[data-slot~='carousel-dots']");
    if (!dots) return;
    return mountCarouselDots({ root: dots });
  },
});

registerScope(SHOW_SCOPES.rovingFocus, {
  eager: true,
  setup: ({ root }) => {
    const group = root.querySelector<HTMLElement>(`[data-ref='${ROVING_GROUP_REF}']`);
    if (!group) return;
    return mountRovingFocus(group, { items: ROVING_ITEM_SELECTOR, orientation: "vertical", typeahead: true });
  },
});

const navDrawer = (root: HTMLElement) => root.querySelector<HTMLDetailsElement>(`[data-ref='${NAV_DRAWER_REF}']`);

registerScope(SHOW_SCOPES.navDrawer, {
  eager: true,
  setup: ({ root }) => {
    const drawer = navDrawer(root);
    if (!drawer) return;
    return mountNavDrawer({ element: drawer, query: NAV_DRAWER_QUERY, panelSelector: NAV_DRAWER_PANEL });
  },
  on: {
    [NAV_DRAWER_CLOSE]: ({ root }) => {
      const drawer = navDrawer(root);
      if (drawer) drawer.open = false;
    },
  },
});

// Every property is written through CSSOM rather than a `style` attribute: forge ships
// `style-src 'self'` with no style nonce, and `render-to-string.ts` drops `style` attributes.
registerScope(CUSTOMISE_SCOPE, {
  eager: true,
  setup: ({ root, state }) => {
    const doc = readOwnerDocument(root);
    const html = doc.documentElement;
    const written = new Set<string>();

    const rows = SCALE_ROWS.flatMap((row) => {
      const host = doc.querySelector<HTMLElement>(`[${SCALE_ROW_ATTR}="${row.id}"]`);
      if (host === null) return [];
      return [
        {
          row,
          cells: [...host.querySelectorAll<HTMLElement>("td")],
          swatches: [...host.querySelectorAll<HTMLElement>("[data-swatch]")],
          hexes: [...host.querySelectorAll<HTMLElement>(`[${HEX_ATTR}]`)],
        },
      ];
    });
    const ratioCells = new Map([...doc.querySelectorAll<HTMLElement>("[data-ratio]")].map((el) => [el.dataset.ratio ?? "", el]));
    const readouts = new Map(DIALS.map((dial) => [dial.field, root.querySelector(`[data-readout="${dial.field}"]`)]));
    const picker = root.querySelector("select[data-preset-picker]") as ValueControl | null;
    const output = doc.querySelector("[data-scheme-output] code");
    const share = doc.querySelector("[data-share-url]");

    const unbind = bindControls(root, state as SignalRecord<Record<string, unknown>>);

    /** Write and remember, so the disposer can name exactly what it added. */
    const set = (el: HTMLElement, property: string, value: string) => {
      el.style.setProperty(property, value);
      if (el === html) written.add(property);
    };

    const view = readOwnerWindow(root);
    let frame = 0;
    let pending: { generated: ReturnType<typeof buildTheme>; dials: DialValues } | null = null;

    const paintText = () => {
      frame = 0;
      if (pending === null) return;
      if (output !== null) output.textContent = formatSchemeCss(pending.generated, pending.dials);
      if (share !== null) share.textContent = `${doc.location.pathname}?${formatDialQuery(pending.dials)}`;
    };

    const theme = createComputed(() => {
      const dials: DialValues = {};
      // `??` cannot catch a NaN, and `Number("")` is 0 while `Number("x")` is NaN — an unguarded read
      // gives `NaN\u00b0` readouts, a `?ah=NaN` share URL and an `oklch(NaN% ...)` the browser drops.
      for (const dial of DIALS) {
        const parsed = Number(state[dial.field]?.value ?? dial.fallback);
        dials[dial.field] = Number.isFinite(parsed) ? parsed : dial.fallback;
      }
      return { dials, generated: buildTheme(dials) };
    });

    createEffect(() => {
      const { dials, generated } = theme.value;

      // One value per property, both modes inside it: the browser picks the branch, so nothing here
      // has to notice the theme toggle rewriting `<html>`'s class list.
      for (const [name, value] of listScaleVars("gray", generated.gray)) set(html, name, value);
      for (const [name, value] of listScaleVars("accent", generated.accent)) set(html, name, value);
      set(html, RADIUS_PROPERTY, `${dials.radius ?? 10}px`);
      for (const [name, value] of listShapeVars(dials)) set(html, name, value);

      // Each row is painted on its own element: the semantic tokens compute on `:root` and inherit
      // as literals, so a nested `.dark` class could never give one row the other mode's scale.
      for (const { row, cells, swatches, hexes } of rows) {
        const scale = generated[row.family][row.mode].solid;

        const page = scale[0];
        const muted = scale[10];
        const edge = scale[5];
        for (const cell of cells) if (page !== undefined) cell.style.setProperty("background-color", page);
        for (const cell of hexes) if (muted !== undefined) cell.style.setProperty("color", muted);

        for (const swatch of swatches) {
          const hex = scale[Number(swatch.dataset.swatch)];
          if (hex !== undefined) swatch.style.setProperty("background-color", hex);
          if (edge !== undefined) swatch.style.setProperty("border-color", edge);
        }
        for (const cell of hexes) {
          const hex = scale[Number(cell.dataset.hex)];
          if (hex !== undefined) cell.textContent = hex;
        }
      }

      for (const entry of listLiveRatios(generated)) {
        const cell = ratioCells.get(entry.key);
        if (cell !== undefined && cell.textContent !== entry.text) cell.textContent = entry.text;
      }

      for (const dial of DIALS) {
        const readout = readouts.get(dial.field);
        if (readout != null) readout.textContent = `${dials[dial.field] ?? dial.fallback}${dial.unit}`;
      }

      // The picker names the scheme on the page, so a lever dragged off a preset must move it to
      // `custom`; which preset the dials name is derived, so it is painted and never stored.
      const picked = matchPreset(dials)?.id ?? PRESET_CUSTOM;
      if (picker !== null && picker.value !== picked) picker.value = picked;

      // `formatSchemeCss` rebuilds the whole stylesheet text, and the effect runs once per dial input —
      // so a drag paid for a dozen rebuilds nobody could read. Only the last one before paint is.
      pending = { generated, dials };
      if (frame === 0) frame = view.requestAnimationFrame(paintText);
    });

    return () => {
      unbind();
      if (frame !== 0) view.cancelAnimationFrame(frame);
      for (const property of written) html.style.removeProperty(property);
    };
  },
  on: {
    // Translating a preset into dial values is this page's business, not the control's
    // (`UI_SSR_COMPONENTS.md` §2a).
    [PRESET_ACTION]: ({ el, state }) => {
      const preset = SCHEME_PRESETS.find((candidate) => candidate.id === (el as ValueControl).value);
      if (preset === undefined) return;
      for (const field of PRESET_FIELDS) {
        const dial = state[field];
        if (dial !== undefined) dial.value = preset[field];
      }
    },
  },
});

// Keyed by the button it belongs to, the way `resume.ts` keys its own live-scope map. This module is
// browser-only, which `CODE_RULES.md` §1e exempts from the module-state prohibition.
const copyTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

// Lazy: the button stamps `data-on-click`, which is exactly what a lazy scope resumes on.
registerScope(COPY_SCOPE, {
  setup: () => () => {
    for (const timer of copyTimers.values()) clearTimeout(timer);
    copyTimers.clear();
  },
  on: {
    [COPY_ACTION]: ({ el }) => {
      const target = COPY_TARGETS.find((candidate) => candidate.id === el.getAttribute(COPY_TARGET_ATTR));
      if (target === undefined) return;
      const doc = readOwnerDocument(el);
      const label = el.querySelector<HTMLElement>(`[${COPY_LABEL_ATTR}]`);
      // Read off the DOM rather than recomputed from the dials, so what is copied is exactly what
      // the reader is looking at.
      const text = doc.querySelector(target.source)?.textContent ?? "";

      // The label is left alone on failure: a control reading "Copied" over an empty clipboard is
      // worse than one that says nothing.
      const fail = () => announce(target.failed, { channel: COPY_SCOPE, politeness: "assertive", repeat: true, within: el });

      const confirm = () => {
        if (label !== null) label.textContent = target.copied;
        announce(target.announce, { channel: COPY_SCOPE, repeat: true, within: el });
        const previous = copyTimers.get(el);
        if (previous !== undefined) clearTimeout(previous);
        copyTimers.set(
          el,
          setTimeout(() => {
            if (label !== null) label.textContent = target.label;
            copyTimers.delete(el);
          }, COPY_CONFIRM_MS),
        );
      };

      // `navigator.clipboard` is undefined in an insecure context, which every plain-HTTP deploy is.
      // There is no `execCommand` fallback: it is deprecated, and the failure message is honest.
      const clipboard = navigator.clipboard as Clipboard | undefined;
      if (clipboard === undefined || text === "") {
        fail();
        return;
      }
      void clipboard.writeText(text).then(confirm, fail);
    },
  },
});

// Eager: a bound control stamps `data-field` and no `data-on-*`, so a lazy scope has nothing to
// resume on.
registerScope(CONTROLS_DEMO_SCOPE, {
  eager: true,
  setup: ({ root, state }) => {
    const signals = state as SignalRecord<Record<string, unknown>>;
    const unbind = bindControls(root, signals);
    const untext = bindText(root, signals, { format: controlsReadout });
    const unattr = bindAttr(root, signals);
    return () => {
      unattr();
      untext();
      unbind();
    };
  },
});

const toolbarPanel = (root: HTMLElement) => root.querySelector<HTMLElement>("[data-ref='toolbar-panel']");

registerScope(SHOW_SCOPES.toolbar, {
  on: {
    fit: ({ root }) => {
      toolbarPanel(root)?.classList.toggle("max-w-xs");
    },
    toggle: ({ root }) => {
      const panel = toolbarPanel(root);
      if (panel) panel.hidden = !panel.hidden;
    },
    reset: ({ root }) => {
      const panel = toolbarPanel(root);
      if (!panel) return;
      panel.hidden = false;
      panel.classList.add("max-w-xs");
    },
    closeOptions: ({ root }) => {
      root.querySelector<HTMLElement>("[data-slot~='toolbar-flyout']")?.hidePopover();
    },
  },
});

registerScope(SHOW_SCOPES.navbar, {
  on: {
    setFilters: ({ root, el }) => {
      const tokens = (el.dataset.filters ?? "").split(/\s+/).filter(Boolean);
      for (const bar of root.querySelectorAll<HTMLElement>(`[data-scope='${NAVBAR_SCOPE}']`)) {
        bar.dispatchEvent(new CustomEvent(NAVBAR_FILTERS_EVENT, { detail: tokens }));
      }
    },
  },
});

registerScope(SHOW_SCOPES.filter, {
  setup: ({ root, state }) => {
    const items = Array.from(root.querySelectorAll<HTMLElement>("[data-filter-item]")).map((el) => ({
      el,
      text: (el.textContent ?? "").toLowerCase(),
    }));
    const countEl = root.querySelector("[data-ref='count']");
    const querySignal = state.query;
    const visible = createComputed(() => items.filter((i) => i.text.includes(String(querySignal?.value ?? "").toLowerCase())));
    createEffect(() => {
      const shown = new Set(visible.value);
      for (const i of items) i.el.hidden = !shown.has(i);
      if (countEl) countEl.textContent = String(visible.value.length);
    });
  },
  on: {
    filter: ({ el, state }) => {
      const querySignal = state.query;
      if (querySignal) querySignal.value = (el as HTMLInputElement).value;
    },
  },
});

// Eager because the deferral belongs to the module, not the scope: the observer has to be
// watching before the panel is scrolled to, and `registerLazyImport` owns the waiting from there.
registerScope(LAZY_DEMO_SCOPE, {
  eager: true,
  setup: ({ root }) => {
    const stopDemo = registerLazyImport({
      ref: LAZY_DEMO_REF,
      within: root,
      load: () => import("./lazy-panel"),
      init: (mod, el) => mod.mountLazyPanel(el),
    });

    // `onError` is the only channel a caller learns a failed attempt on, so the counter is written
    // from there.
    let attempt = 0;
    const status = root.querySelector(`[data-ref='${LAZY_RETRY_STATUS_REF}']`);
    const stopRetry = registerLazyImport({
      ref: LAZY_RETRY_REF,
      within: root,
      load: () => {
        attempt += 1;
        return attempt > LAZY_RETRY_FAILURES ? import("./lazy-panel") : Promise.reject(new Error(`[show] rejected attempt ${attempt}`));
      },
      init: (mod, el) => mod.mountRetryPanel(el),
      onError: () => {
        if (status !== null) status.textContent = lazyRetryAttempt(attempt);
        announce(lazyRetryAttempt(attempt), { channel: LAZY_DEMO_SCOPE, within: root });
      },
    });

    return () => {
      stopDemo();
      stopRetry();
    };
  },
});

// Lazy: the button stamps `data-on-click`, which is exactly what a lazy scope resumes on.
registerScope(TRANSITION_DEMO_SCOPE, {
  on: {
    [TRANSITION_TOGGLE]: ({ root }) => {
      const panel = root.querySelector(`[data-ref='${TRANSITION_PANEL_REF}']`);
      const status = root.querySelector(`[data-ref='${TRANSITION_STATUS_REF}']`);
      if (panel === null || status === null) return;
      panel.toggleAttribute(TRANSITION_FADED_ATTR);
      status.textContent = TRANSITION_RUNNING;
      registerAfterTransitions(panel, () => {
        status.textContent = panel.hasAttribute(TRANSITION_FADED_ATTR) ? TRANSITION_SETTLED_OUT : TRANSITION_SETTLED_IN;
      });
    },
  },
});
