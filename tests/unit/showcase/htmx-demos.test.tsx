/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { attrOf, attrsOf, elementOf, innerOf, render, tagOf } from "@y-core/forge/testing";

import { FEED_PAGE_SIZE, FEED_PAGES, showcaseFeedPage } from "../../../src/showcase/model/fragments";
import {
  AsyncDialogSection,
  DialogBodyFragment,
  FeedFragment,
  HeadersFragment,
  InfiniteScrollSection,
  OobFragment,
  OobSection,
  ResponseHeadersSection,
  ValidateFormFragment,
  ValidationErrorsSection,
} from "../../../src/showcase/views/htmx-demos";

const SENTINEL = 'hx-trigger="revealed"';

describe("showcaseFeedPage", () => {
  it("answers the first page's rows and the page after it", () => {
    expect(showcaseFeedPage(1)).toEqual({
      page: 1,
      items: ["Item 1", "Item 2", "Item 3", "Item 4", "Item 5", "Item 6", "Item 7", "Item 8"],
      next: 2,
    });
  });

  it("answers the last page's rows and no page after it", () => {
    expect(showcaseFeedPage(FEED_PAGES)).toEqual({
      page: FEED_PAGES,
      items: Array.from({ length: FEED_PAGE_SIZE }, (_, index) => `Item ${(FEED_PAGES - 1) * FEED_PAGE_SIZE + index + 1}`),
      next: null,
    });
  });
});

describe("FeedFragment", () => {
  it("puts the sentinel on the last row of a page before the end, appending the next page when revealed", async () => {
    const out = await render(<FeedFragment data={showcaseFeedPage(1)} />);
    expect(attrsOf(out, SENTINEL)).toEqual({
      "hx-get": "/showcase/ui/api/feed?page=2",
      "hx-target": "#show-feed",
      "hx-swap": "beforeend",
      "hx-trigger": "revealed",
    });
    expect(innerOf(elementOf(out, "li", SENTINEL))).toBe("Item 8");
  });

  it("ends the last page with an end-of-list row and no sentinel", async () => {
    const out = await render(<FeedFragment data={showcaseFeedPage(FEED_PAGES)} />);
    expect([tagOf(out, SENTINEL), out.endsWith('<li class="py-2 text-center text-sm text-muted-foreground">End of list</li>')]).toEqual(["", true]);
  });

  it("renders the first page inside the list the sentinel targets", async () => {
    const list = elementOf(await render(<InfiniteScrollSection />), "ul", 'id="show-feed"');
    expect([innerOf(elementOf(list, "li")), attrOf(list, "hx-get", SENTINEL)]).toEqual(["Item 1", "/showcase/ui/api/feed?page=2"]);
  });
});

describe("AsyncDialogSection", () => {
  it("opens the dialog natively and loads the topic's body into it on the same click", async () => {
    const out = await render(<AsyncDialogSection />);
    const trigger = tagOf(out, 'hx-get="/showcase/ui/api/dialog?topic=swap"');
    expect(
      ["command", "commandfor", "hx-get", "hx-target", "hx-swap", "aria-haspopup", "aria-controls"].map((name) => attrOf(trigger, name)),
    ).toEqual([
      "show-modal",
      "show-async-dialog",
      "/showcase/ui/api/dialog?topic=swap",
      "#show-async-dialog-body",
      "innerHTML",
      "dialog",
      "show-async-dialog",
    ]);
  });

  it("renders the dialog it opens, with the empty body the trigger targets", async () => {
    const out = await render(<AsyncDialogSection />);
    expect([attrOf(out, "id", 'data-slot="dialog"'), innerOf(elementOf(out, "div", 'id="show-async-dialog-body"'))]).toEqual([
      "show-async-dialog",
      "",
    ]);
  });

  it("renders a topic's title and body", async () => {
    const out = await render(<DialogBodyFragment data={{ topic: "swap", title: "T <1>", body: "B & c" }} />);
    expect([innerOf(elementOf(out, "h3")), innerOf(elementOf(out, "p"))]).toEqual(["T &lt;1&gt;", "B &amp; c"]);
  });
});

describe("OobFragment", () => {
  it("appends the row to the log and replaces the badge, both out of band", async () => {
    const out = await render(<OobFragment data={{ item: "beta" }} />);
    expect([attrOf(elementOf(out, "div"), "hx-swap-oob"), attrOf(out, "hx-swap-oob", 'id="show-oob-badge"')]).toEqual([
      "beforeend:#show-oob-log",
      "outerHTML:#show-oob-badge",
    ]);
    expect([innerOf(elementOf(out, "li")), innerOf(elementOf(out, "span"))]).toEqual(["Added beta", "Last added: beta"]);
  });

  it("renders buttons that swap nothing in place, and the log and badge their response targets", async () => {
    const out = await render(<OobSection />);
    expect([
      attrOf(out, "hx-swap", 'hx-get="/showcase/ui/api/oob?item=alpha"'),
      tagOf(out, 'id="show-oob-log"') !== "",
      innerOf(elementOf(out, "span", 'id="show-oob-badge"')),
    ]).toEqual(["none", true, "Last added: none"]);
  });
});

describe("ValidateFormFragment", () => {
  it("lists every message escaped", async () => {
    const out = await render(<ValidateFormFragment data={{ errors: ["<b>bad</b>", "a & b"] }} />);
    expect(innerOf(elementOf(out, "ul"))).toBe("<li>&lt;b&gt;bad&lt;/b&gt;</li><li>a &amp; b</li>");
  });

  it("renders the success banner when nothing failed", async () => {
    const out = await render(<ValidateFormFragment data={{ errors: [] }} />);
    expect([attrOf(out, "data-success", "data-success") === "", innerOf(elementOf(out, "p"))]).toEqual([true, "Looks good — nothing was saved."]);
  });

  it("renders a form that gets the route into the result element", async () => {
    const form = tagOf(await render(<ValidationErrorsSection />), "hx-get");
    expect(["hx-get", "hx-target", "hx-swap"].map((name) => attrOf(form, name))).toEqual([
      "/showcase/ui/api/validate-form",
      "#show-validate-form-result",
      "innerHTML",
    ]);
  });
});

describe("HeadersFragment", () => {
  it("renders every HxRequest field beside the step and hxTarget", async () => {
    const out = await render(
      <HeadersFragment
        data={{
          step: "3",
          hx: { enabled: true, boosted: true, source: "button#a", target: "dl#b", requestType: "partial", currentUrl: "https://x.test/" },
          target: "dl#b",
        }}
      />,
    );
    const texts = (tag: string) => [...out.matchAll(new RegExp(`<${tag}\\b[^>]*>([^<]*)</${tag}>`, "g"))].map(([, text]) => text);
    expect([texts("dt"), texts("dd")]).toEqual([
      ["Step", "enabled", "boosted", "requestType", "source", "target", "currentUrl", "hxTarget"],
      ["3", "true", "true", "partial", "button#a", "dl#b", "https://x.test/", "dl#b"],
    ]);
  });

  it("listens for the trigger event on the body and fetches an info toast, swapping nothing in place", async () => {
    const out = await render(<ResponseHeadersSection />);
    expect(attrsOf(out, "hidden")).toEqual({
      hidden: "",
      "hx-get": "/showcase/ui/api/toast?type=info",
      "hx-trigger": "show-headers-stepped from:body",
      "hx-swap": "none",
    });
  });
});
