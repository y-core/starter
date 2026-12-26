import { describe, expect, it } from "bun:test";

import { CSRF_FIELD_DEFAULT } from "@y-core/forge/form";
import { createFakeR2, findElements, issueTestCsrfToken, readAttribute } from "@y-core/forge/testing";

import { RATELIMITS } from "../../../src/app/env.schema";
import type { AppEnv } from "../../../src/app/types";
import { SHOWCASE_OUTSIDE_FORM, SHOWCASE_PATHS } from "../../../src/showcase/model/paths";
import { APP_KEY, FORM_ACTION_ORIGINS, createTestEnv } from "../../env";
import { createAdmittingLimiter, createSpentLimiter } from "../../limiter";
import { app } from "../app";
import { SITE_ORIGIN } from "../bindings";
import { createShowcaseEnv } from "./env";

const showcaseEnv = createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2() });

const POSTS = {
  flash: SHOWCASE_PATHS.api.flash,
  turnstileVerify: SHOWCASE_PATHS.api.turnstileVerify,
  markdownPreview: SHOWCASE_PATHS.api.markdownPreview,
  markdownTasks: SHOWCASE_PATHS.api.markdownTasks,
  r2ObjectsWrite: SHOWCASE_PATHS.r2ObjectsWrite,
  d1QueriesWrite: SHOWCASE_PATHS.d1QueriesWrite,
};

const answerOf = async (path: string, headers: Record<string, string>) => {
  const res = await app.request(
    `https://example.com${path}`,
    {
      method: "POST",
      body: "a=1",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "CF-Connecting-IP": "203.0.113.1",
        "X-CSRF-Token": await issueTestCsrfToken(APP_KEY, path),
        ...headers,
      },
    },
    showcaseEnv,
  );
  return { status: res.status, body: await res.text() };
};

const answersOf = async (headers: Record<string, string>) =>
  Object.fromEntries(await Promise.all(Object.entries(POSTS).map(async ([name, path]) => [name, await answerOf(path, headers)])));

const everyPostForbidden = () => Object.fromEntries(Object.keys(POSTS).map((name) => [name, { status: 403, body: "Forbidden" }]));

describe("showcaseOriginGuard on every showcase POST", () => {
  it("refuses a validly tokened cross-site post from a foreign origin with 403", async () => {
    expect(await answersOf({ Origin: "https://evil.com", "Sec-Fetch-Site": "cross-site" })).toEqual(everyPostForbidden());
  });

  it("refuses a validly tokened post from a foreign origin behind a forged same-origin Fetch-Metadata header with 403, which Fetch-Metadata alone would pass", async () => {
    expect(await answersOf({ Origin: "https://evil.com", "Sec-Fetch-Site": "same-origin" })).toEqual(everyPostForbidden());
  });

  it("refuses a validly tokened post carrying neither Origin nor Fetch-Metadata with 403", async () => {
    expect(await answersOf({})).toEqual(everyPostForbidden());
  });
});

function limiterEnv(SHOWCASE_RATE_LIMITER: unknown): AppEnv {
  return createShowcaseEnv({ SHOWCASE_BUCKET: createFakeR2(), SHOWCASE_RATE_LIMITER });
}

const SAME_ORIGIN: Record<string, string> = { Origin: SITE_ORIGIN, "Sec-Fetch-Site": "same-origin", "CF-Connecting-IP": "203.0.113.1" };

const spentLimiter = () => createSpentLimiter(...Object.values(POSTS).map((path) => `${SAME_ORIGIN["CF-Connecting-IP"]}:${path}`));

async function tokenlessAnswers(env: AppEnv, headers: Record<string, string> = SAME_ORIGIN) {
  const answers = await Promise.all(
    Object.entries(POSTS).map(async ([name, path]) => {
      const res = await app.request(
        `${SITE_ORIGIN}${path}`,
        { method: "POST", body: "a=1", headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers } },
        env,
      );
      return [name, { status: res.status, body: await res.text(), retryAfter: res.headers.get("retry-after") }] as const;
    }),
  );
  return Object.fromEntries(answers);
}

const everyPost = (answer: { status: number; body: string; retryAfter: string | null }) =>
  Object.fromEntries(Object.keys(POSTS).map((name) => [name, answer]));

describe("the showcase POSTs' guard order: origin, then rate limit, then CSRF", () => {
  it("refuses a foreign token-less post at the origin check, never asking the limiter", async () => {
    const limiter = await spentLimiter();

    expect(await tokenlessAnswers(limiterEnv(limiter), { ...SAME_ORIGIN, Origin: "https://evil.com", "Sec-Fetch-Site": "cross-site" })).toEqual(
      everyPost({ status: 403, body: "Forbidden", retryAfter: null }),
    );
    expect(limiter.keys).toEqual([]);
  });

  it("refuses a same-origin token-less post the limiter has no budget for with 429 and the binding's period as Retry-After, before the CSRF check", async () => {
    expect(await tokenlessAnswers(limiterEnv(await spentLimiter()))).toEqual(
      everyPost({ status: 429, body: "Too many requests. Please try again later.", retryAfter: String(RATELIMITS.SHOWCASE_RATE_LIMITER.period) }),
    );
  });

  it("keys each showcase POST's budget by the caller's address and its own route", async () => {
    const limiter = await spentLimiter();
    await tokenlessAnswers(limiterEnv(limiter));

    expect(limiter.keys.toSorted()).toEqual(
      Object.values(POSTS)
        .map((path) => `203.0.113.1:${path}`)
        .toSorted(),
    );
  });

  it("answers 503 on every showcase POST when SHOWCASE_RATE_LIMITER is absent", async () => {
    const { SHOWCASE_RATE_LIMITER: _absent, ...env } = limiterEnv(createAdmittingLimiter());

    expect(await tokenlessAnswers(createTestEnv(env))).toEqual(everyPost({ status: 503, body: "Service Unavailable", retryAfter: null }));
  });

  it("refuses a same-origin token-less post the limiter admits with 403 on every state-changing POST, and lets the render-only previews through to their schema", async () => {
    const forbidden = { status: 403, body: "Forbidden", retryAfter: null };
    const sourceMissing = {
      status: 422,
      body: '<div class="relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone-fg:var(--color-destructive-foreground)] [--tone-soft-border:var(--color-status-danger-border)] [--tone-soft-fg:var(--color-status-danger-subtle-foreground)] [--tone-soft:var(--color-status-danger-subtle)] [--tone-text:var(--color-destructive-text)] [--tone:var(--color-destructive)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)]" data-announce-failure="Please correct the following fields."><p>Please correct the following fields.</p><ul class="mt-2 list-disc ps-5"><li>source</li></ul></div>',
      retryAfter: null,
    };

    expect(await tokenlessAnswers(limiterEnv(createAdmittingLimiter()))).toEqual({
      flash: forbidden,
      turnstileVerify: forbidden,
      markdownPreview: sourceMissing,
      markdownTasks: sourceMissing,
      r2ObjectsWrite: forbidden,
      d1QueriesWrite: forbidden,
    });
  });

  it("refuses a JSON post with 415 on every showcase POST, before the origin check", async () => {
    const answers = await Promise.all(
      Object.entries(POSTS).map(async ([name, path]) => {
        const res = await app.request(
          `${SITE_ORIGIN}${path}`,
          {
            method: "POST",
            body: "{}",
            headers: { "Content-Type": "application/json", Origin: "https://evil.com", "Sec-Fetch-Site": "cross-site" },
          },
          limiterEnv(createAdmittingLimiter()),
        );
        return [name, { status: res.status, body: await res.text(), retryAfter: res.headers.get("retry-after") }] as const;
      }),
    );

    expect(Object.fromEntries(answers)).toEqual(everyPost({ status: 415, body: "Unsupported Media Type", retryAfter: null }));
  });
});

// Tokened, so the CSRF policy lets each through to the router, which serves none of them a PUT.
describe("a wrong method on the showcase POSTs", () => {
  it("answers a validly tokened JSON PUT to every one of them with 404, since the form-shape guard holds only the POST", async () => {
    const statuses = await Promise.all(
      Object.entries(POSTS).map(async ([name, path]) => {
        const res = await app.request(
          `https://example.com${path}`,
          {
            method: "PUT",
            body: "{}",
            headers: {
              Origin: SITE_ORIGIN,
              "Content-Type": "application/json",
              "CF-Connecting-IP": "203.0.113.1",
              "X-CSRF-Token": await issueTestCsrfToken(APP_KEY, path),
            },
          },
          showcaseEnv,
        );
        return [name, res.status];
      }),
    );

    expect(Object.fromEntries(statuses)).toEqual(Object.fromEntries(Object.keys(POSTS).map((name) => [name, 404])));
  });
});

describe("the showcase's off-site form destination", () => {
  const formActionOf = (res: Response) =>
    (res.headers.get("content-security-policy") ?? "")
      .split(";")
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith("form-action"));

  it("is admitted by form-action on every page, beside 'self' and the other slices' origins", async () => {
    const expected = ["form-action 'self'", ...FORM_ACTION_ORIGINS].join(" ");

    for (const path of ["/", SHOWCASE_PATHS.runtime]) {
      const res = await app.request(`${SITE_ORIGIN}${path}`, {}, showcaseEnv);
      expect(formActionOf(res)).toBe(expected);
    }
    // warden-allow apps-code-review-substring-markup — membership in an array of origins
    expect(FORM_ACTION_ORIGINS).toContain(SHOWCASE_OUTSIDE_FORM.origin);
  });

  it("is posted to by the runtime page's off-site form, which carries no CSRF field", async () => {
    const html = await (await app.request(`${SITE_ORIGIN}${SHOWCASE_PATHS.runtime}`, {}, showcaseEnv)).text();

    const [form = ""] = findElements(html, "form", `action="${SHOWCASE_OUTSIDE_FORM.action}"`);

    expect(new URL(SHOWCASE_OUTSIDE_FORM.action).origin).not.toBe(new URL(SITE_ORIGIN).origin);
    expect(readAttribute(form, "method")).toBe("post");
    expect(findElements(form, "input", `name="${CSRF_FIELD_DEFAULT}"`)).toEqual([]);
  });
});
