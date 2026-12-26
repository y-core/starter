import { describe, expect, it } from "bun:test";

import { buildTheme, DIALS, formatSchemeCss, listLiveRatios, listScalePairs, SCHEME_PRESETS } from "@y-core/forge/ui/contracts/theme";
import type { DialValues } from "@y-core/forge/ui/contracts/theme";

import {
  customizeDials,
  DIAL_COPY,
  deriveRatioKey,
  listLeverRows,
  matchPreset,
  OUTPUT_TARGETS,
  STEP_SEGMENTS,
} from "../../../src/showcase/model/customize-contract";
import type { CustomizeDial } from "../../../src/showcase/model/types";

const at = (overrides: DialValues = {}): DialValues => ({ ...Object.fromEntries(DIALS.map((dial) => [dial.field, dial.fallback])), ...overrides });

const schemeCss = (dials: DialValues) => formatSchemeCss(buildTheme(dials), dials);

const preset = (id: string) => {
  const found = SCHEME_PRESETS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`forge ships no "${id}" preset`);
  return found;
};

const HUES = [0, 43, 120, 252, 359] as const;

describe("matchPreset", () => {
  it("names each shipped scheme at the gray dials that reproduce it", () => {
    expect(SCHEME_PRESETS.map((each) => matchPreset(at({ grayHue: each.grayHue, grayChroma: each.grayChroma })))).toEqual([...SCHEME_PRESETS]);
  });

  it("reads only the gray dials, so a preset survives any accent or shape change", () => {
    const slate = preset("slate");
    expect(
      matchPreset(at({ grayHue: slate.grayHue, grayChroma: slate.grayChroma, accentHue: 12, accentChroma: 40, radius: 0, controlH: 56 })),
    ).toBe(slate);
  });

  it("names no scheme for dials between presets", () => {
    const stone = preset("stone");
    const slate = preset("slate");
    expect(
      [
        { grayHue: stone.grayHue + 1, grayChroma: stone.grayChroma },
        { grayHue: stone.grayHue, grayChroma: stone.grayChroma + 1 },
        { grayHue: stone.grayHue, grayChroma: slate.grayChroma },
        { grayHue: 120, grayChroma: 77 },
      ].map((gray) => matchPreset(at(gray))),
    ).toEqual([undefined, undefined, undefined, undefined]);
  });

  it("names neutral at zero gray chroma whatever the gray hue", () => {
    expect([...HUES, 1, 180, 360].map((grayHue) => matchPreset(at({ grayHue, grayChroma: 0 }))?.id)).toEqual(
      [...HUES, 1, 180, 360].map(() => "neutral"),
    );
  });

  it("is justified by the scheme: at zero gray chroma the hue changes no byte of the CSS, above it every hue does", () => {
    const untinted = HUES.map((grayHue) => schemeCss(at({ grayHue, grayChroma: 0 })));
    expect(untinted).toEqual(HUES.map(() => schemeCss(at({ grayHue: 0, grayChroma: 0 }))));
    expect(new Set(HUES.map((grayHue) => schemeCss(at({ grayHue, grayChroma: preset("gray").grayChroma })))).size).toBe(HUES.length);
  });
});

describe("deriveRatioKey", () => {
  const keysFor = () =>
    listScalePairs().flatMap((pair) => (["light", "dark"] as const).map((mode) => deriveRatioKey(pair.token, pair.background.token, mode)));

  it("spells every key forge's live ratios carry, and no other", () => {
    for (const dials of [at(), at({ grayHue: 258, grayChroma: 42, accentHue: 12 })]) {
      expect(keysFor().toSorted()).toEqual(
        listLiveRatios(buildTheme(dials))
          .map((ratio) => ratio.key)
          .toSorted(),
      );
    }
  });

  it("keeps a token audited on two backgrounds as two keys", () => {
    expect(new Set(keysFor()).size).toBe(keysFor().length);
  });
});

describe("DIAL_COPY", () => {
  it("names exactly forge's dials", () => {
    expect(Object.keys(DIAL_COPY).toSorted()).toEqual(DIALS.map((dial) => dial.field).toSorted());
  });

  it("draws each dial's short name out of its full label", () => {
    // warden-allow apps-code-review-substring-markup — label copy, not markup
    expect(Object.entries(DIAL_COPY).filter(([, copy]) => !copy.label.toLowerCase().includes(copy.short.toLowerCase()))).toEqual([]);
  });
});

describe("customizeDials", () => {
  it("carries forge's dials in forge's order, each value untouched by the copy laid over it", () => {
    expect(customizeDials.map(({ label: _label, group: _group, short: _short, ...dial }) => dial)).toEqual([...DIALS]);
  });

  it("lays each dial's own copy over it", () => {
    expect(customizeDials.map(({ field, label, group, short }) => [field, { label, group, short }])).toEqual(
      DIALS.map((dial) => [dial.field, DIAL_COPY[dial.field]]),
    );
  });
});

describe("listLeverRows", () => {
  const dial = (field: string, group: string | null): CustomizeDial => ({
    field,
    param: field,
    min: 0,
    max: 1,
    step: 1,
    fallback: 0,
    unit: "",
    label: field,
    group,
    short: field,
  });

  it("rides consecutive dials of one group on one row", () => {
    const rows = listLeverRows([dial("a", "A"), dial("b", "A"), dial("c", "B"), dial("d", "B"), dial("e", "B")]);
    expect(rows.map((row) => row.map((each) => each.field))).toEqual([
      ["a", "b"],
      ["c", "d", "e"],
    ]);
  });

  it("starts a new row when a group recurs after another dial", () => {
    const rows = listLeverRows([dial("a", "A"), dial("b", "B"), dial("c", "A")]);
    expect(rows.map((row) => row.map((each) => each.field))).toEqual([["a"], ["b"], ["c"]]);
  });

  it("never joins standalone dials, even side by side", () => {
    const rows = listLeverRows([dial("a", null), dial("b", null), dial("c", "A"), dial("d", null)]);
    expect(rows.map((row) => row.map((each) => each.field))).toEqual([["a"], ["b"], ["c"], ["d"]]);
  });

  it("returns no rows for no dials", () => {
    expect(listLeverRows([])).toEqual([]);
  });
});

describe("STEP_SEGMENTS", () => {
  it("bands every step of a generated scale exactly once, with no empty band", () => {
    const steps = buildTheme(at()).gray.light.solid.length;
    expect(STEP_SEGMENTS.reduce((total, segment) => total + segment.span, 0)).toBe(steps);
    expect(STEP_SEGMENTS.filter((segment) => !Number.isInteger(segment.span) || segment.span < 1)).toEqual([]);
  });
});

describe("OUTPUT_TARGETS", () => {
  it("gives each target its own id, so a repaint resolves to one button", () => {
    expect(new Set(OUTPUT_TARGETS.map((target) => target.id)).size).toBe(OUTPUT_TARGETS.length);
  });
});
