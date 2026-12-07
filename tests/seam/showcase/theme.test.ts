/** The theme customiser as this app serves it: inside the shell, kept out of the index, and read entirely off its URL. */
import { describe, expect, it } from "bun:test";

import { readAttribute, readAttributes, findElement, readInnerMarkup, findTag } from "@y-core/forge/testing";

import { app } from "../app";
import { createMinimumEnv } from "../bindings";

const MINIMUM_ENV = createMinimumEnv();

const NOINDEX = '<meta name="robots" content="noindex">';

const THEME_PATH = "/showcase/ui/theme";

const pageText = async (search = "") => (await app.request(`${THEME_PATH}${search}`, {}, MINIMUM_ENV)).text();

const sliderValue = (html: string, field: string) => readAttribute(findTag(html, `data-field="${field}"`), "value");

describe("the theme customiser page", () => {
  it("answers 200 inside this app's shell, titled Theme and kept out of the index", async () => {
    const res = await app.request(THEME_PATH, {}, MINIMUM_ENV);
    const text = await res.text();

    expect(res.status).toBe(200);
    expect(findElement(text, "title")).toBe("<title>Theme — Forge Studio</title>");
    expect(findElement(text, "meta", 'name="robots"')).toBe(NOINDEX);
    expect(readAttributes(text, 'id="primary-nav"')).toEqual({
      "data-slot": "navbar",
      id: "primary-nav",
      "data-navbar-drawer": "",
      "data-side": "top",
    });
  });

  it("heads the page Theme customiser", async () => {
    expect(readInnerMarkup(findElement(await pageText(), "h1"))).toBe("Theme customiser");
  });

  it("prints forge's neutral gray step 11 at the default dials", async () => {
    const grayLight = findElement(await pageText(), "tbody", 'data-scale-row="gray-light"');
    expect(readInnerMarkup(findElement(grayLight, "td", 'data-hex="10"'))).toBe("#646464");
  });

  it("carries each dial the URL names into its slider", async () => {
    const text = await pageText("?gh=256&gc=45&ah=267&ac=195&r=4");

    expect(["grayHue", "grayChroma", "accentHue", "accentChroma", "radius"].map((field) => sliderValue(text, field))).toEqual([
      "256",
      "45",
      "267",
      "195",
      "4",
    ]);
  });

  it("clamps an out-of-range dial and falls back on an unparseable one rather than refusing the page", async () => {
    const res = await app.request(`${THEME_PATH}?gc=99999&gh=abc`, {}, MINIMUM_ENV);
    const text = await res.text();

    expect(res.status).toBe(200);
    expect([sliderValue(text, "grayChroma"), sliderValue(text, "grayHue")]).toEqual(["100", "0"]);
  });

  it("offers a share URL on this app's own theme route, carrying every dial", async () => {
    const res = await app.request(`${THEME_PATH}?gh=256&gc=45`, {}, MINIMUM_ENV);

    expect(findElement(await res.text(), "code", "data-share-url")).toBe(
      "<code data-share-url>/showcase/ui/theme?ah=267&amp;ac=115&amp;gh=256&amp;gc=45&amp;r=10&amp;rf=10&amp;rb=16&amp;ch=40</code>",
    );
  });
});
