/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { readAttribute, readAttributes, readAttributeValues, findElements, render, findTag, findTags } from "@y-core/forge/testing";
import { deriveFieldId } from "@y-core/forge/ui/core";

import type { ControlsDemoState } from "../../../src/showcase/model/types";
import { SECTIONS } from "../../../src/showcase/views/catalog";
import { ControlsDemos } from "../../../src/showcase/views/controls-demos";
import { demoCoverage, sectionBodies } from "./coverage.fixture";

const html = await render(<ControlsDemos />);
const bodies = sectionBodies(html);

const body = (id: string): string => bodies.get(id) ?? "";

const BOUND_FIELD: Record<string, keyof ControlsDemoState> = {
  "controls-input": "text",
  "controls-select": "unit",
  "controls-slider": "level",
  "controls-switch": "enabled",
  "controls-textarea": "notes",
  "controls-toggle-group": "align",
  "controls-toggle": "bold",
  "controls-number-field": "count",
  "controls-otp-input": "code",
  "controls-radio-group": "plan",
  "controls-checkbox-group": "toppings",
  "controls-file-input": "avatar",
};

const STATE = {
  text: "Ada Lovelace",
  email: "",
  unit: "mm",
  precision: "in",
  level: 40,
  zoom: 100,
  enabled: true,
  notifications: false,
  notes: "Two lines of notes.",
  summary: "",
  align: "center",
  weight: "bold",
  mirror: "type here",
  count: 3,
  bold: true,
  plan: "standard",
  toppings: ["olives", "basil"],
  avatar: "",
  code: "",
  pin: "1234",
};

// Two per control, in render order: the default instance, then the second one in another state.
const READOUTS: [keyof ControlsDemoState, string][] = [
  ["mirror", "type here"],
  ["text", "Ada Lovelace"],
  ["email", "(empty)"],
  ["unit", "mm"],
  ["precision", "in"],
  ["level", "40"],
  ["zoom", "100"],
  ["enabled", "on"],
  ["notifications", "off"],
  ["notes", "Two lines of notes."],
  ["summary", "(empty)"],
  ["align", "center"],
  ["weight", "bold"],
  ["bold", "on"],
  ["count", "3"],
  ["code", "(empty)"],
  ["pin", "1234"],
  ["plan", "standard"],
  ["toppings", "olives, basil"],
  ["avatar", "(empty)"],
];

const READOUT_CLASS = "text-sm text-muted-foreground tabular-nums";
const LABEL_CLASS = "flex w-fit items-center gap-2 text-sm leading-snug font-medium text-foreground group-data-[disabled]/field:opacity-50";

describe("ControlsDemos", () => {
  it("stamps exactly one resumable scope carrying the whole band state", () => {
    const state = JSON.stringify(STATE).replaceAll('"', "&quot;");
    expect(findTags(html, 'data-scope="show-controls"')).toEqual([
      `<div data-scope="show-controls" data-island-state="${state}" class="space-y-10">`,
    ]);
  });

  it("binds each controls variant's slotted control to its field", () => {
    const unbound = demoCoverage
      .filter((demo) => demo.barrel === "controls")
      .flatMap((demo) =>
        demo.axes.flatMap(({ marker }) => {
          if (marker.kind !== "pattern") return [];
          const slot = marker.source.split('"')[1] ?? "";
          const fields = readAttributeValues(body(demo.section), "data-field", `data-slot="${slot}"`);
          return fields.includes(BOUND_FIELD[demo.section] ?? "") ? [] : [`${demo.section}: ${slot}`];
        }),
      );

    expect(unbound).toEqual([]);
    expect(Object.keys(BOUND_FIELD)).toHaveLength(12);
  });

  it("paints the text and slider controls from the shared state", () => {
    expect(
      [findTag(html, 'data-field="text"'), findTag(html, 'data-field="level"')].map((tag) => ({
        slot: readAttribute(tag, "data-slot"),
        value: readAttribute(tag, "value"),
        id: readAttribute(tag, "id"),
      })),
    ).toEqual([
      { slot: "input", value: "Ada Lovelace", id: deriveFieldId("text") },
      { slot: "slider", value: "40", id: deriveFieldId("level") },
    ]);
  });

  it("selects the state's unit and no other option", () => {
    expect(findElements(body("controls-select"), "option")).toEqual([
      '<option data-slot="select-option" value="mm" selected>Millimetres</option>',
      '<option data-slot="select-option" value="cm">Centimetres</option>',
      '<option data-slot="select-option" value="in">Inches</option>',
      '<option data-slot="select-option" value="mm">Millimetres</option>',
      '<option data-slot="select-option" value="in" selected>Inches</option>',
    ]);
  });

  it("checks the switch input the state enables", () => {
    expect(findTag(html, 'data-field="enabled"')).toBe(
      '<input data-slot="switch-input" type="checkbox" role="switch" class="peer sr-only" checked data-field="enabled" id="field-enabled" name="enabled">',
    );
  });

  it("renders the notes as the textarea's own text", () => {
    expect(/<textarea[^>]*>([\s\S]*?)<\/textarea>/.exec(body("controls-textarea"))?.[1]).toBe("Two lines of notes.");
  });

  it("checks exactly the radio the state aligns to", () => {
    const items = findTags(body("controls-toggle-group"), 'data-slot="toggle-group-input"');
    expect(items.map((item) => readAttribute(item, "data-value"))).toEqual(["left", "center", "right", "regular", "medium", "bold"]);
    expect(items.filter((item) => item.includes(" checked")).map((item) => readAttribute(item, "data-value"))).toEqual(["center", "bold"]);
  });

  it("renders one readout per bound field, formatted by the contract", () => {
    expect(findElements(html, "output")).toEqual(
      READOUTS.map(([field, readout]) => `<output data-bind-text="${field}" class="${READOUT_CLASS}">${readout}</output>`),
    );
  });

  it("points every standalone label at the control it names", () => {
    expect(findTags(html, 'data-slot="label"')).toEqual(
      [
        "native-name",
        "mirror",
        "outside-name",
        "text",
        "email",
        "unit",
        "precision",
        "level",
        "zoom",
        "notes",
        "summary",
        "count",
        "code",
        "pin",
        "avatar",
      ].map((field) => `<label data-slot="label" for="${deriveFieldId(field)}" class="${LABEL_CLASS}">`),
    );
  });

  it("names the switch from the label wrapping it, with no separate one", () => {
    const switchBody = body("controls-switch");
    expect(findElements(switchBody, "label").map((label) => findTag(label))).toEqual([
      '<label data-slot="switch" data-label-placement="after" data-size="md" class="group/switch state-busy state-disabled inline-flex min-h-control-sm w-fit items-center gap-2 state-invalid">',
      '<label data-slot="switch" data-label-placement="before" data-size="md" class="group/switch state-busy state-disabled inline-flex min-h-control-sm w-fit items-center gap-2 state-invalid flex-row-reverse">',
    ]);
    expect(switchBody.indexOf('data-field="enabled"')).toBeGreaterThan(switchBody.indexOf("<label"));
    expect(switchBody.indexOf('data-field="enabled"')).toBeLessThan(switchBody.indexOf("</label>"));
  });

  it("names the toggle group from the group itself, never from a standalone label", () => {
    const groupBody = body("controls-toggle-group");

    // Each item is its own `<label>` wrapping a radio — that is what makes the group work with no
    // script. What must not appear is a *standalone* `Label`, which would name a control twice.
    expect(findTags(groupBody, 'data-slot="label"')).toEqual([]);
    expect(findTags(groupBody, 'data-slot="toggle-group-item"')).toHaveLength(6);
    expect(findElements(groupBody, "fieldset").map((fieldset) => readAttribute(fieldset, "aria-label"))).toEqual(["Text alignment", "Font weight"]);
  });

  it("shows the same control twice, native beside bound, then a native form posted off-site", () => {
    const section = body("native-and-reactive");
    expect(findElements(section, "h3")).toEqual([
      '<h3 class="text-sm font-semibold text-foreground">Native SSR</h3>',
      '<h3 class="text-sm font-semibold text-foreground">Bound</h3>',
      '<h3 class="text-sm font-semibold text-foreground">Posted off-site</h3>',
    ]);
    expect(findTags(section, 'data-slot="input"').map((tag) => readAttributes(tag)["data-field"])).toEqual([undefined, "mirror", undefined]);
  });

  it("lists every band section in the catalog under one group", () => {
    const bound = SECTIONS.filter((section) => section.group === "Bound Controls");
    expect(bound.map((section) => section.id)).toEqual([
      "native-and-reactive",
      "controls-input",
      "controls-select",
      "controls-slider",
      "controls-switch",
      "controls-textarea",
      "controls-toggle-group",
      "controls-toggle",
      "controls-number-field",
      "controls-otp-input",
      "controls-radio-group",
      "controls-checkbox-group",
      "controls-file-input",
    ]);
    expect(bound.filter((section) => !bodies.has(section.id)).map((section) => section.id)).toEqual([]);
  });
});
