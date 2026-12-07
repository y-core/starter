/** The resumable scope that owns the `registerAfterTransitions` demo. @internal */
export const TRANSITION_DEMO_SCOPE = "show-after-transitions";

/** The `data-on-click` action that fades the panel out or back in. @internal */
export const TRANSITION_TOGGLE = "toggle-fade";

/** The `data-ref` of the panel whose opacity transitions. @internal */
export const TRANSITION_PANEL_REF = "transition-panel";

/** The `data-ref` of the line the scope rewrites as the transition starts and settles. @internal */
export const TRANSITION_STATUS_REF = "transition-status";

/** The attribute whose presence fades the panel out. @internal */
export const TRANSITION_FADED_ATTR = "data-faded";

/** The status line before the first click. @internal */
export const TRANSITION_IDLE = "Idle — press the button to fade the panel.";

/** The status line while the transition runs. @internal */
export const TRANSITION_RUNNING = "Transitioning…";

/** The status line once the fade-out has settled. @internal */
export const TRANSITION_SETTLED_OUT = "Settled — the panel has faded out.";

/** The status line once the fade-in has settled. @internal */
export const TRANSITION_SETTLED_IN = "Settled — the panel is back.";

/** The demo's explanatory note. @internal */
export const TRANSITION_NOTE =
  "registerAfterTransitions runs a callback once every transition on an element settles, and at once when none is running — so with reduced motion the status below settles on the click itself.";

/** The panel's own text. @internal */
export const TRANSITION_PANEL = "This panel fades over half a second.";

/** The toggle button's label. @internal */
export const TRANSITION_BUTTON = "Fade the panel";
