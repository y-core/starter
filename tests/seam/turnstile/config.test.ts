import { describe, expect, it } from "bun:test";

import { app } from "../app";
import { createMinimumEnv } from "../bindings";
import { normalisedCsp } from "../headers";

/** Cloudflare's published origin for the Turnstile script, its siteverify call and its challenge frame. */
const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

/** Each directive's sources, with the per-request nonce normalised. */
async function directives(): Promise<Record<string, string[]>> {
  const csp = normalisedCsp(await app.request("/", {}, createMinimumEnv())) ?? "";
  return Object.fromEntries(
    csp.split(";").map((directive) => {
      const [name = "", ...sources] = directive.trim().split(/\s+/);
      return [name, sources];
    }),
  );
}

describe("the CSP on GET / while the Turnstile slice is kept", () => {
  it("admits the Turnstile origin to script-src, connect-src and frame-src", async () => {
    const csp = await directives();

    expect({ script: csp["script-src"], connect: csp["connect-src"], frame: csp["frame-src"] }).toEqual({
      script: ["'self'", "'nonce-N'", TURNSTILE_ORIGIN],
      connect: ["'self'", TURNSTILE_ORIGIN],
      frame: ["'self'", TURNSTILE_ORIGIN],
    });
  });
});
