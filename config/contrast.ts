import { ACCEPTED_CONTRAST } from "@y-core/forge/ui/contracts/theme";
import type { AcceptedContrastRow } from "@y-core/forge/ui/contracts/theme";

// Re-derived with forge's own `computeContrastRatio` over each step's resolved sRGB, in both modes, against
// every surface `--border` is drawn on — the figures below are measured, never carried over.
const BORDER: AcceptedContrastRow = {
  token: "--border",
  step: "--gray-6",
  value: { light: "oklch(88.53% 0.0425 205)", dark: "oklch(34.85% 0.0597 205)" },
  measured: { light: { "--background": 1.33, "--card": 1.35, "--muted": 1.22 }, dark: { "--background": 1.7, "--card": 1.57, "--muted": 1.42 } },
  reason:
    "decorative separation only — a hairline, a divider, a surface edge. It identifies no control and reports no state, so WCAG 1.4.11 does not bind. This app's ramp carries chroma where forge's is achromatic, which moves every figure and is why the row is re-measured here rather than inherited.",
};

/** Every pair no criterion binds, with this app's `--border` replacing the inherited one. @public */
export const ACCEPTED: readonly AcceptedContrastRow[] = [BORDER, ...ACCEPTED_CONTRAST.filter((row) => row.token !== BORDER.token)];
