import { describe, expect, it } from "bun:test";

// warden-allow code-rules-import-alias — forge and the showcase each export a `TURNSTILE_TEST_KEYS`
import { TURNSTILE_TEST_KEYS as CLOUDFLARE_TEST_KEYS } from "@y-core/forge/testing/form";

import { loadTurnstileOptions, TURNSTILE_TEST_KEYS } from "../../../src/showcase/model/turnstile";

const params = (query: string) => new URLSearchParams(query);

const UNSET = {
  key: "pass",
  size: "normal",
  load: "eager",
  challenge: "render",
  appearance: "always",
  action: "playground",
  cData: "",
  language: "auto",
  tabindex: null,
};

describe("loadTurnstileOptions", () => {
  it("defaults every option when the query string says nothing", () => {
    expect(loadTurnstileOptions(params(""))).toEqual(UNSET);
  });

  it("reads every option the panel can set", () => {
    expect(
      loadTurnstileOptions(
        params("key=block&size=compact&load=focus&challenge=submit&appearance=execute&action=sign_up&cData=order-4821&language=de&tabindex=3"),
      ),
    ).toEqual({
      key: "block",
      size: "compact",
      load: "focus",
      challenge: "submit",
      appearance: "execute",
      action: "sign_up",
      cData: "order-4821",
      language: "de",
      tabindex: 3,
    });
  });

  it("falls back to the default for a value no control could produce", () => {
    expect(loadTurnstileOptions(params("key=hostile&size=huge&load=later&challenge=maybe&appearance=never&language=xx"))).toEqual(UNSET);
  });

  it("keeps an action the panel cleared, rather than restoring the verify route's", () => {
    expect(loadTurnstileOptions(params("action=")).action).toBe("");
  });

  it("drops an action outside Cloudflare's charset rather than forwarding it", () => {
    expect(loadTurnstileOptions(params("action=sign up")).action).toBe("");
    expect(loadTurnstileOptions(params(`action=${"a".repeat(33)}`)).action).toBe("");
    expect(loadTurnstileOptions(params(`action=${"a".repeat(32)}`)).action).toBe("a".repeat(32));
  });

  it("drops a cData outside Cloudflare's charset rather than forwarding it", () => {
    expect(loadTurnstileOptions(params("cData=order 4821")).cData).toBe("");
    expect(loadTurnstileOptions(params(`cData=${"a".repeat(256)}`)).cData).toBe("");
    expect(loadTurnstileOptions(params(`cData=${"a".repeat(255)}`)).cData).toBe("a".repeat(255));
  });

  it("drops a tabindex that is not a whole number in range", () => {
    expect(loadTurnstileOptions(params("tabindex=1.5")).tabindex).toBeNull();
    expect(loadTurnstileOptions(params("tabindex=-2")).tabindex).toBeNull();
    expect(loadTurnstileOptions(params("tabindex=99999")).tabindex).toBeNull();
    expect(loadTurnstileOptions(params("tabindex=-1")).tabindex).toBe(-1);
  });
});

describe("TURNSTILE_TEST_KEYS", () => {
  it("offers only keys Cloudflare publishes as test keys", () => {
    expect(TURNSTILE_TEST_KEYS.map((key) => key.siteKey)).toEqual([
      CLOUDFLARE_TEST_KEYS.site.pass,
      CLOUDFLARE_TEST_KEYS.site.block,
      CLOUDFLARE_TEST_KEYS.site.interactive,
      CLOUDFLARE_TEST_KEYS.site.invisible,
    ]);
  });
});
