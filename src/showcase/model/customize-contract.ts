import { DIALS, SCHEME_PRESETS } from "@y-core/forge/ui/contracts/theme";
import type { DialValues, Mode, SchemePreset } from "@y-core/forge/ui/contracts/theme";

import type { CustomizeDial, DialCopy, OutputTarget, ScaleRow, StepSegment } from "./types";

export const CUSTOMIZE_SCOPE = "customize";

/** Valued with the id of the output its button copies. */
export const OUTPUT_TARGET_ATTR = "data-output-target";

export const OUTPUT_TARGETS: readonly OutputTarget[] = [
  {
    id: "url",
    label: "Copy link",
    copied: "Share link copied to the clipboard",
    failed: "This browser will not let the page copy; select the link and copy it instead",
  },
  {
    id: "css",
    label: "Copy CSS",
    copied: "Scheme CSS copied to the clipboard",
    failed: "This browser will not let the page copy; select the CSS and copy it instead",
  },
];

/** Input-only: an explicit `gh` or `gc` beside it wins. */
export const PRESET_PARAM = "p";

export const PRESET_ACTION = "applyPreset";

/** Stands for dials no shipped scheme reproduces. */
export const PRESET_CUSTOM = "";

export const PRESET_FIELDS = ["grayHue", "grayChroma"] as const;

// At zero gray chroma the hue changes no byte of the generated scheme, so every hue there is `neutral`.
export function matchPreset(dials: DialValues): SchemePreset | undefined {
  return SCHEME_PRESETS.find((preset) => dials.grayChroma === preset.grayChroma && (preset.grayChroma === 0 || dials.grayHue === preset.grayHue));
}

/** Valued with the row's id. */
export const SCALE_ROW_ATTR = "data-scale-row";

/** Valued with the 0-indexed step. */
export const HEX_ATTR = "data-hex";

export const SCALE_ROWS: readonly ScaleRow[] = [
  { id: "accent-light", family: "accent", mode: "light", label: "Accent scale, light surface" },
  { id: "accent-dark", family: "accent", mode: "dark", label: "Accent scale, dark surface" },
  { id: "gray-light", family: "gray", mode: "light", label: "Gray scale, light surface" },
  { id: "gray-dark", family: "gray", mode: "dark", label: "Gray scale, dark surface" },
];

/** The spans must total twelve. */
export const STEP_SEGMENTS: readonly StepSegment[] = [
  { label: "Surfaces", span: 2 },
  { label: "Interactive", span: 3 },
  { label: "Decorative edges", span: 3 },
  { label: "Solid fills", span: 2 },
  { label: "Text and focus", span: 2 },
];

// Must equal the `key` forge's `listLiveRatios` stamps on each ratio, which the client looks cells up by.
export function deriveRatioKey(token: string, background: string, mode: Mode): string {
  return `${token}|${background}:${mode}`;
}

export const DIAL_COPY: Readonly<Record<string, DialCopy>> = {
  accentHue: { label: "Accent hue", group: "Accent", short: "hue" },
  accentChroma: { label: "Accent chroma", group: "Accent", short: "chroma" },
  grayHue: { label: "Gray hue", group: "Gray", short: "hue" },
  grayChroma: { label: "Gray tint", group: "Gray", short: "tint" },
  radius: { label: "Corner radius", group: null, short: "Corner radius" },
  radiusField: { label: "Field radius", group: "Shape", short: "field" },
  radiusBox: { label: "Box radius", group: "Shape", short: "box" },
  controlH: { label: "Control height", group: "Shape", short: "height" },
};

export const customizeDials: readonly CustomizeDial[] = DIALS.map((dial) => {
  const copy = DIAL_COPY[dial.field];
  if (copy === undefined) throw new Error(`customizeDials: no copy for the dial "${dial.field}"`);
  return { ...dial, ...copy };
});

export function listLeverRows(dials: readonly CustomizeDial[] = customizeDials): readonly (readonly CustomizeDial[])[] {
  const rows: CustomizeDial[][] = [];
  for (const dial of dials) {
    const last = rows[rows.length - 1];
    if (dial.group !== null && last !== undefined && last[0]?.group === dial.group) last.push(dial);
    else rows.push([dial]);
  }
  return rows;
}
