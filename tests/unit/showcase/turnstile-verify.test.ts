/** The Turnstile verify action given a secret, on a bare app with siteverify stubbed. */
import { afterAll, beforeAll, describe, expect, it } from "bun:test";

import { Forge } from "@y-core/forge/app";
import { createLogger, createRequestLogger } from "@y-core/forge/logging";
import { findElement, readInnerMarkup, issueTestCsrfToken, createQuietChannel } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { createTurnstileVerifyController } from "../../../src/showcase/controllers/turnstile-verify";
import { showcaseRouteMap } from "../../../src/showcase/routes";
import { APP_KEY, CONFIG_ENV } from "../../env";

const VERIFY_URL = "https://example.com/showcase/ui/api/turnstile-verify";

let _savedFetch: typeof globalThis.fetch;
let siteverifyAnswer: object = { success: false };

beforeAll(() => {
  _savedFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json(siteverifyAnswer);
});

afterAll(() => {
  globalThis.fetch = _savedFetch;
});

const createVerifyApp = () => {
  const app = new Forge<AppEnv>(createLogger("app", { channels: [createQuietChannel()] }));
  app.use("*", createRequestLogger<AppEnv>({ channels: () => [createQuietChannel()] }));
  app.map(
    showcaseRouteMap.api.turnstileVerify,
    createTurnstileVerifyController(() => "secret"),
  );
  return app;
};

/** What the action's rate-limit and CSRF guards need before the pipeline under test runs. */
const GUARDED_ENV = { ...CONFIG_ENV, SHOWCASE_RATE_LIMITER: { limit: async () => ({ success: true }) } } as unknown as AppEnv;

const post = async (fields: Record<string, string>) => {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  const headers = {
    "Sec-Fetch-Site": "same-origin",
    "CF-Connecting-IP": "203.0.113.1",
    "X-CSRF-Token": await issueTestCsrfToken(APP_KEY, new URL(VERIFY_URL).pathname),
  };
  return createVerifyApp().request(VERIFY_URL, { method: "POST", body, headers }, GUARDED_ENV);
};

const alertParts = (html: string) => [
  readInnerMarkup(findElement(html, "div", 'data-slot="alert-title"')),
  readInnerMarkup(findElement(html, "div", 'data-slot="alert-description"')),
];

describe("the Turnstile verify action, configured", () => {
  it("refuses a post carrying no token with 422, naming the turnstile guard", async () => {
    const res = await post({ email: "ada@example.com" });

    expect(res.status).toBe(422);
    expect(alertParts(await res.text())).toEqual([
      "Refused by the turnstile guard",
      "No token reached the server — the widget never ran, or its hidden field was stripped.",
    ]);
  });

  it("refuses a token siteverify rejects with 422, and does not claim to be unconfigured", async () => {
    siteverifyAnswer = { success: false };
    const res = await post({ email: "ada@example.com", "cf-turnstile-response": "a-widget-token" });
    const html = await res.text();

    expect(res.status).toBe(422);
    expect(alertParts(html)).toEqual([
      "Refused by the turnstile guard",
      "Cloudflare refused the token. On the always-blocks key this is the expected answer.",
    ]);
    expect(html.includes("No secret key is configured")).toBe(false);
  });

  it("refuses a token solved for another action with 422, naming the mismatch", async () => {
    siteverifyAnswer = { success: true, hostname: "example.com", action: "contact" };
    const res = await post({ email: "ada@example.com", "cf-turnstile-response": "a-widget-token" });

    expect(res.status).toBe(422);
    expect(alertParts(await res.text())).toEqual([
      "Refused by the turnstile guard",
      "The token was minted for a different action than the route expected.",
    ]);
  });

  it("answers Verified when siteverify passes a token minted for the request's own host", async () => {
    siteverifyAnswer = { success: true, hostname: "example.com", action: "playground" };
    const res = await post({ email: "ada@example.com", "cf-turnstile-response": "a-widget-token" });

    expect(res.status).toBe(200);
    expect(alertParts(await res.text())[0]).toBe("Verified");
  });
});
