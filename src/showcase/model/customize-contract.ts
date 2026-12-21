import { DIALS, SCHEME_PRESETS } from "@y-core/forge/ui/contracts/theme";
import type { DialValues, Mode, SchemePreset } from "@y-core/forge/ui/contracts/theme";

import type { CustomizeDial, DialCopy, OutputTarget, ScaleRow, StepSegment } from "./types";

/** Resumable-scope name the theme customizer's lever panel stamps. @internal */
export const CUSTOMIZE_SCOPE = "customize";

/** The attribute each copy button carries, valued with its target's id, so a repaint can find the button whose value it rewrites. @internal */
export const OUTPUT_TARGET_ATTR = "data-output-target";

/** What the theme customizer hands you, and what the copy button beside each says and speaks. @internal */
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

/** The input-only query parameter a preset travels under; an explicit `gh`/`gc` beside it wins. @internal */
export const PRESET_PARAM = "p";

/** The scope action a pick fires; picking is a command that writes the dials, never a field binding. @internal */
export const PRESET_ACTION = "applyPreset";

/** The option value standing for "no shipped scheme reproduces these dials". @internal */
export const PRESET_CUSTOM = "";

/** The gray dials a preset sets, and the only fields the picker drives. @internal */
export const PRESET_FIELDS = ["grayHue", "grayChroma"] as const;

// At zero gray chroma the hue changes no byte of the generated scheme, so every hue there is `neutral`.
/** The shipped scheme a set of dials reproduces, or `undefined` when they sit between presets. @internal */
export function matchPreset(dials: DialValues): SchemePreset | undefined {
  return SCHEME_PRESETS.find((preset) => dials.grayChroma === preset.grayChroma && (preset.grayChroma === 0 || dials.grayHue === preset.grayHue));
}

/** The `data-` attribute marking a preview row, valued with the row's id. @internal */
export const SCALE_ROW_ATTR = "data-scale-row";

/** The `data-` attribute marking a printed hex, valued with the 0-indexed step. @internal */
export const HEX_ATTR = "data-hex";

/** The rows of the preview: each generated scale, drawn on the surface it belongs to. @internal */
export const SCALE_ROWS: readonly ScaleRow[] = [
  { id: "accent-light", family: "accent", mode: "light", label: "Accent scale, light surface" },
  { id: "accent-dark", family: "accent", mode: "dark", label: "Accent scale, dark surface" },
  { id: "gray-light", family: "gray", mode: "light", label: "Gray scale, light surface" },
  { id: "gray-dark", family: "gray", mode: "dark", label: "Gray scale, dark surface" },
];

/** The bands a scale's steps are drawn under; `span` must total twelve. @internal */
export const STEP_SEGMENTS: readonly StepSegment[] = [
  { label: "Surfaces", span: 2 },
  { label: "Interactive", span: 3 },
  { label: "Decorative edges", span: 3 },
  { label: "Solid fills", span: 2 },
  { label: "Text and focus", span: 2 },
];

// Must equal the `key` forge's `listLiveRatios` stamps on each ratio, which the client looks cells up by.
/** The `data-ratio` value one live-ratio cell carries. @internal */
export function deriveRatioKey(token: string, background: string, mode: Mode): string {
  return `${token}|${background}:${mode}`;
}

/** Each forge dial's copy on the theme customizer, keyed by the dial's `field`. @internal */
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

/** Forge's dials, in render order, each carrying its theme customizer copy. @internal */
export const customizeDials: readonly CustomizeDial[] = DIALS.map((dial) => {
  const copy = DIAL_COPY[dial.field];
  if (copy === undefined) throw new Error(`customizeDials: no copy for the dial "${dial.field}"`);
  return { ...dial, ...copy };
});

/** Groups the dials into lever rows: consecutive dials sharing a `group` ride one row. @internal */
export function listLeverRows(dials: readonly CustomizeDial[] = customizeDials): readonly (readonly CustomizeDial[])[] {
  const rows: CustomizeDial[][] = [];
  for (const dial of dials) {
    const last = rows[rows.length - 1];
    if (dial.group !== null && last !== undefined && last[0]?.group === dial.group) last.push(dial);
    else rows.push([dial]);
  }
  return rows;
}
