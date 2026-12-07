import { afterAll, beforeAll, describe, expect, it, spyOn } from "bun:test";

import { assets } from "@assets";
import {
  AUTH_SESSION_MAX_MS,
  AUTH_TOTP_LOCKOUT_MS,
  createEmailChangeFlow,
  createNonceStore,
  createUserStore,
  importAuthKeyRing,
} from "@y-core/forge/auth";
import type { AuthSecondFactorKind } from "@y-core/forge/auth";
import { ok } from "@y-core/forge/result";
import { createD1Client } from "@y-core/forge/storage/db";
import {
  readAttribute,
  readAttributes,
  buildRequest,
  captureLogs,
  collectExecutionContext,
  findElement,
  createFakeAuthD1,
  readInnerMarkup,
  issueTestCsrfToken,
} from "@y-core/forge/testing";
import { openBunD1 } from "@y-core/forge/testing/d1/bun";
import type { TestD1 } from "@y-core/forge/testing/d1/bun";
import { deriveTotpCodes } from "@y-core/forge/testing/totp";

import { configStore, securityHeaders } from "../../../src/app/config";
import type { AppEnv } from "../../../src/app/types";
import { authPageRouteMap } from "../../../src/auth/routes";
import { createWorker } from "../../../src/worker";
import { ADMIN_APPROVAL_CODE, APP_KEY, AUTH_KEY, CONFIG_ENV, TURNSTILE_TESTING_ENV } from "../../env";
import { app } from "../app";
import { SITE_ORIGIN, createMinimumEnv } from "../bindings";
import { anonymousSession, signedInSession } from "./session";

type AuthApp = typeof app;

/** The production app writing every record to a channel the case reads. */
function capturedApp() {
  const capture = captureLogs();
  return { via: createWorker(securityHeaders, () => [capture.channel]), records: capture.records };
}

const USER_ID = "01890a5d-ac96-774b-bcce-b302099a8057";
const USER_EMAIL = "ada@example.com";
const UNKNOWN_EMAIL = "grace@example.com";
const NEW_EMAIL = "ada.lovelace@example.com";

const SIGNIN_PATH = "/auth/signin";
const SIGNUP_PATH = "/auth/signup";
const ENROL_FINISH_PATH = "/auth/enrol/passkey/register/finish";
const CONFIRM_PATH = "/auth/email-change/confirm";

const NOT_SIGNED_IN = '{"error":"Not signed in."}';
const CEREMONY_REFUSED = '{"error":"The passkey was not accepted."}';
const NOTHING_OWED = '{"error":"This account owes no factor enrolment."}';
const STEP_UP_OWED = '{"error":"This account owes a step-up verification."}';

const MOVED = "Your email address has been changed. Sign in again to continue.";
const FORWARDED = `Check ${NEW_EMAIL} for the last link, and open it to finish the change.`;
const UNAVAILABLE = "Something went wrong on our side. Try the link again in a few minutes.";
const STALE = "This link was replaced by a newer request — use the latest email.";
const REFUSED = "That confirmation link is no longer valid. Request the change again from your account.";
const UNRECOGNISED = "That did not match. Ask for a new code and try again.";

/** Every lowercase discriminant of `AuthSigninReason`, `AuthEmailChangeReason` and `AuthStoreError` a body must never echo. */
const REASON_WORDS = [
  "unrecognised",
  "unavailable",
  "consumed",
  "expired",
  "deactivated",
  "unchanged",
  "throttled",
  "conflict",
  "not-found",
  "invalid",
];

/** The address every POST arrives from, unless a case is measuring the key or its absence. */
const CALLER_IP = "203.0.113.1";

// The auth group's rate limit covers its reads too, so even a GET of the sign-in page answers 503
// without this.
const CALLER: Record<string, string> = { "CF-Connecting-IP": CALLER_IP };

// What a same-origin browser POST actually carries: `Sec-Fetch-Site` is the veto `createOriginProtection`
// applies, `Origin` the allowlist check, and a request missing either is refused.
const BROWSER_POST: Record<string, string> = { ...CALLER, Origin: SITE_ORIGIN, "Sec-Fetch-Site": "same-origin" };

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const SITE_HOSTNAME = new URL(SITE_ORIGIN).hostname;

/** The host `app.request` sends a bare path to, and so the one forge pins each Turnstile token to. */
const REQUEST_HOSTNAME = "localhost";

const TURNSTILE_FIELD = "cf-turnstile-response";

/** The widget action each guarded form is bound to, so a token solved on one form is refused at another. */
const CHALLENGE = { signin: "auth-signin", signup: "auth-signup", verify: "auth-verify", resend: "auth-resend", approval: "approval" } as const;

const CHALLENGE_REFUSAL = "Verification failed. Please try again.";
const APPROVAL_REFUSAL = "Approval failed. Please try again.";

/** A token siteverify answers as a solve of the widget bound to `action`, rendered on `hostname`. */
function solve(action: string, hostname = REQUEST_HOSTNAME): string {
  return `${action}@${hostname}`;
}

/** `fields` as a browser posts them once the widget has written `token`. */
function challenged(fields: Record<string, string> | URLSearchParams, token: string): URLSearchParams {
  const body = new URLSearchParams(fields);
  body.set(TURNSTILE_FIELD, token);
  return body;
}

/** Cloudflare's answer to a token: the action and hostname of the solve `solve` encoded, or a refusal for any other token. */
function siteverify(request: string): Response {
  const token = (JSON.parse(request) as { response: string }).response;
  const at = token.lastIndexOf("@");
  if (at === -1) return Response.json({ success: false, "error-codes": ["invalid-input-response"] });
  return Response.json({ success: true, action: token.slice(0, at), hostname: token.slice(at + 1) });
}

let savedFetch: typeof globalThis.fetch;

beforeAll(() => {
  savedFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    input.toString() === SITEVERIFY_URL ? siteverify(String(init?.body)) : savedFetch(input, init)) as typeof globalThis.fetch;
});

afterAll(() => {
  globalThis.fetch = savedFetch;
});

interface AuthState {
  admin?: boolean;
  /** The address the account is held under, so a case can measure how the page escapes it. */
  email?: string;
  /** `null` is an account that never answered a link, which is what turns an email change into one stage rather than two. */
  emailVerifiedAt?: number | null;
  /** The statement the database refuses, for the cases about what a page does when the store is down. */
  failOn?: (sql: string) => Error | null;
  createdAt?: number;
  /** The second factors this account holds, confirmed. Absent is an account that enrolled none. */
  factors?: readonly AuthSecondFactorKind[];
}

// Every factor this app mandates, plus the one it merely offers: the state of an account that owes
// nothing at all. Anything less owes an enrolment, which is the point of the mandatory requirement.
const SETTLED: readonly AuthSecondFactorKind[] = ["totp-app", "passkey"];

function authEnv(state: AuthState = {}) {
  const db = createFakeAuthD1(
    [
      {
        id: USER_ID,
        email: state.email ?? USER_EMAIL,
        ...(state.emailVerifiedAt === undefined ? {} : { emailVerifiedAt: state.emailVerifiedAt }),
        ...(state.createdAt === undefined ? {} : { createdAt: state.createdAt }),
        isAdmin: state.admin === true,
        factors: (state.factors ?? []).map((kind) => ({ kind })),
      },
    ],
    state.failOn === undefined ? {} : { failOn: state.failOn },
  );
  const env = {
    ...createMinimumEnv(),
    DB: db,
    // Present because an absent binding is a 503 rather than a skipped guard; the case that judges
    // the limiter replaces it.
    RATE_LIMITER: { limit: async () => ({ success: true }) },
  } as unknown as AppEnv;
  return { env, db };
}

// `claimFirstAdmin` puts its whole guard inside the writing statement — `WHERE id = ? AND <no admin
// yet>` — which `createFakeAuthD1`, reporting nothing written, can only ever refuse.
/** The env of a settled, non-admin account on a real SQLite database carrying this app's migration. */
function claimEnv(verified = true) {
  return sqliteEnv(SETTLED, verified);
}

/** The env of a non-admin account holding `factors`, confirmed, on a real SQLite database carrying this app's migration. */
async function sqliteEnv(factors: readonly AuthSecondFactorKind[], verified = true, email = USER_EMAIL) {
  const db = await openBunD1();
  const hex = USER_ID.replaceAll("-", "");
  const now = Date.now();
  await db.binding.exec(
    `INSERT INTO auth_users (id, email, email_key, email_verified_at, is_admin, created_at, updated_at)
     VALUES (unhex('${hex}'), '${email}', '${email}', ${verified ? now : "NULL"}, 0, ${now}, ${now})`,
  );
  for (const [index, kind] of factors.entries()) {
    await db.binding.exec(
      `INSERT INTO auth_factors (id, user_id, kind, confirmed_at, created_at, updated_at)
       VALUES (unhex('${index.toString(16).padStart(32, "0")}'), unhex('${hex}'), '${kind}', ${now}, ${now}, ${now})`,
    );
  }
  const { env } = authEnv({ factors: SETTLED });
  return { env: { ...env, DB: db.binding } as unknown as AppEnv, db };
}

/** Whether the account the claim runs against holds the administrator role, read off the database. */
async function isAdmin(db: TestD1): Promise<boolean> {
  return (await db.rows<{ is_admin: number }>("SELECT is_admin FROM auth_users"))[0]?.is_admin === 1;
}

function anonymous(env: AppEnv) {
  return anonymousSession(env, USER_EMAIL);
}

function signedIn(env: AppEnv, steppedUp = false, signedInAt = Date.now()) {
  return signedInSession(env, USER_ID, steppedUp, signedInAt);
}

/** The session cookie a browser holds after `res`: the one it set, or `cookie` where it set none. */
function sessionCookieAfter(res: Response, cookie: string): string {
  return (
    res.headers
      .getSetCookie()
      .find((line) => line.startsWith("__Host-session="))
      ?.split(";")[0] ?? cookie
  );
}

/** The one refusal an auth form renders under `field`, whole. */
function fieldRefusal(message: string, field = "email"): string {
  return `<p data-slot="field-error" class="text-sm font-normal text-destructive-text" id="field-${field}-error"><svg data-slot="icon" viewBox="0 0 24 24" class="me-2 inline-block size-4" aria-hidden="true"><use href="${assets.path("svg/sprite.svg")}#icon-alert"></use></svg>${message}</p>`;
}

/** The description of the alert the verify page raises above its forms, whole. */
function alertDescriptionOf(html: string): string {
  return findElement(html, "div", 'data-slot="alert-description"');
}

function headingOf(html: string): string {
  return findElement(html, "h1");
}

/** The whole `tag` element carrying `data-ref="<ref>"`, children included. */
function refOf(html: string, tag: string, ref: string): string {
  return findElement(html, tag, `data-ref="${ref}"`);
}

/** The one paragraph the email-change confirmation page reports its outcome in. */
function paragraphOf(html: string): string {
  return findElement(html, "p", 'class="text-muted-foreground"');
}

/** The navbar's own attributes, which every page rendered inside this app's chrome carries. */
const PRIMARY_NAV = { "data-slot": "navbar", id: "primary-nav", "data-navbar-drawer": "", "data-side": "top" };

// A browser submits every named control the form rendered, not the fields a test remembered to build
// — so a field a view grows and the action does not accept fails here rather than in production.
/** Every `name`/`value` pair of the first form in `html`, as the body a browser would post. */
function formBody(html: string, typed: Record<string, string> = {}): URLSearchParams {
  const form = /<form[^>]*>[\s\S]*?<\/form>/.exec(html)?.[0] ?? "";
  const body = new URLSearchParams();
  for (const match of form.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    const tag = match[2] ?? "";
    const name = /\sname="([^"]*)"/.exec(tag)?.[1];
    if (name === undefined) continue;
    body.set(name, typed[name] ?? /\svalue="([^"]*)"/.exec(tag)?.[1] ?? "");
  }
  return body;
}

async function post(
  path: string,
  env: AppEnv,
  cookie: string,
  token: string,
  body: BodyInit,
  contentType?: string,
  via: AuthApp = app,
): Promise<Response> {
  return via.request(
    path,
    {
      method: "POST",
      headers: { ...BROWSER_POST, cookie, "X-CSRF-Token": token, ...(contentType === undefined ? {} : { "content-type": contentType }) },
      body,
    },
    env,
  );
}

/** Mints a real email-change token against the same key ring and nonce store the mounted app reads. */
async function emailChangeToken(db: Parameters<typeof createD1Client>[0]): Promise<string> {
  let issued = "";
  const deferred: Promise<unknown>[] = [];
  const flow = createEmailChangeFlow({
    keys: await importAuthKeyRing([AUTH_KEY]),
    users: createUserStore(createD1Client(db)),
    nonces: createNonceStore(createD1Client(db), { prefix: "nonce" }),
    notifier: {
      send: (message) => {
        if (message.kind === "email-change") issued = message.url;
        return Promise.resolve(ok());
      },
    },
    defer: (work) => {
      deferred.push(work);
    },
    confirmUrl: (token) => token,
  });
  await flow.request(USER_ID, NEW_EMAIL, Date.now());
  await Promise.all(deferred);
  return issued;
}

/** Opens a confirmation link, as a browser behind Cloudflare would: the limiter's key rides on every request. */
function openLink(env: AppEnv, token?: string, cookie?: string, via: AuthApp = app): Promise<Response> {
  const query = token === undefined ? "" : `?token=${encodeURIComponent(token)}`;
  return via.request(`${CONFIRM_PATH}${query}`, { headers: { ...CALLER, ...(cookie === undefined ? {} : { cookie }) } }, env);
}

/** Opens the link and submits the form it renders, as its owner's browser would, through `via`. */
async function confirm(env: AppEnv, token: string, via: AuthApp = app): Promise<Response> {
  const { cookie } = await anonymous(env);
  const html = await (await openLink(env, token, cookie, via)).text();
  return post(CONFIRM_PATH, env, cookie, readAttribute(html, "value", 'data-slot="form-csrf"'), formBody(html), undefined, via);
}

/** Posts `body` to the confirmation path under a valid session-bound CSRF token, with no page opened first. */
async function submitConfirm(env: AppEnv, body: Record<string, string>): Promise<Response> {
  const { cookie, id } = await anonymous(env);
  return post(CONFIRM_PATH, env, cookie, await issueTestCsrfToken(APP_KEY, CONFIRM_PATH, { subject: id }), new URLSearchParams(body));
}

/** Refuses every statement touching `table` once `armed()` — after the token is minted, so only the confirmation sees the outage. */
function storeDown(table: string, armed: () => boolean): (sql: string) => Error | null {
  return (sql) => (armed() && sql.includes(table) ? new Error("D1 is unreachable") : null);
}

describe("auth mount", () => {
  it("serves the sign-in page from the mounted auth route map", async () => {
    const { env } = authEnv();
    const res = await app.request(SIGNIN_PATH, { headers: CALLER }, env);
    expect(res.status).toBe(200);
    expect(headingOf(await res.text())).toBe('<h1 class="text-xl">Sign in</h1>');
  });

  it("serves the sign-up page from the mounted auth route map", async () => {
    const { env } = authEnv();
    const res = await app.request(SIGNUP_PATH, { headers: CALLER }, env);
    expect(res.status).toBe(200);
    expect(headingOf(await res.text())).toBe('<h1 class="text-xl">Create an account</h1>');
  });

  it("carries the security headers onto a guard refusal", async () => {
    const { env } = authEnv();
    const res = await app.request("/account/passkeys", { headers: CALLER }, env);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });
});

describe("requireAuth on /account", () => {
  it("sends an anonymous visitor to sign-in with the return path", async () => {
    const { env } = authEnv();
    const res = await app.request("/account/passkeys", { headers: CALLER }, env);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/auth/signin?next=%2Faccount%2Fpasskeys");
  });

  it("admits a signed-in visitor who owes nothing", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await app.request("/account/passkeys", { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(200);
    expect(headingOf(await res.text())).toBe('<h1 class="text-xl">Your passkeys</h1>');
  });
});

// Each of these differs from the admitted visitor above in exactly one fact about the session, and
// every one of them is a sign-in the mounted guard has to refuse rather than merely fail to renew.
describe("the absolute session lifetime and the session row", () => {
  const SIGNIN_NEXT = "/auth/signin?next=%2Faccount%2Fpasskeys";

  it("refuses a session carrying no sign-in token", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await anonymous(env);
    const res = await app.request("/account/passkeys", { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(SIGNIN_NEXT);
  });

  it("refuses a session established longer ago than the absolute lifetime", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true, Date.now() - AUTH_SESSION_MAX_MS);
    const res = await app.request("/account/passkeys", { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(SIGNIN_NEXT);
  });

  // The cookie holds only the token, so the row is the session: one request admitted, the row
  // deleted, and the same cookie refused.
  it("signs the visitor out once the session's row is deleted", async () => {
    const { env, db } = await sqliteEnv(SETTLED);
    const { cookie } = await signedIn(env, true);
    expect((await app.request("/account/passkeys", { headers: { ...CALLER, cookie } }, env)).status).toBe(200);

    await db.binding.exec("DELETE FROM auth_sessions");
    const res = await app.request("/account/passkeys", { headers: { ...CALLER, cookie } }, env);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(SIGNIN_NEXT);
  });

  it("keeps a signed-in visitor signed in across requests under cookie storage", async () => {
    const { env } = await sqliteEnv(SETTLED);
    let { cookie } = await signedIn(env, true);
    for (let request = 0; request < 3; request += 1) {
      const res = await app.request("/account/passkeys", { headers: { ...CALLER, cookie } }, env);
      expect(res.status).toBe(200);
      cookie = sessionCookieAfter(res, cookie);
    }
  });
});

// `SECOND_FACTOR_REQUIREMENTS` makes the authenticator app mandatory and the passkey optional here, so
// flipping that switch is what every case below would change.
describe("the second-factor configuration this app ships", () => {
  it("sends a signed-in visitor owing the mandatory factor to the page that enrols it", async () => {
    const { env } = authEnv();
    const { cookie } = await signedIn(env);
    const res = await app.request(authPageRouteMap.account.href(), { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/enrol/totp");
  });

  it("sends an anonymous visitor to sign in, carrying the page it was asked for", async () => {
    const { env } = authEnv();
    const res = await app.request(authPageRouteMap.account.href(), {}, env);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/auth/signin?next=%2Faccount");
  });

  // The gap the per-factor requirement closes: an account holding *a* second factor reads as settled
  // unless `resolve` names only what is owed.
  it("owes the mandatory factor to a visitor who enrolled only the optional one", async () => {
    const { env } = authEnv({ factors: ["passkey"] });
    const { cookie } = await signedIn(env, true);
    const res = await app.request(authPageRouteMap.account.href(), { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/enrol/totp");
  });

  // The only case that pins `stepUpPath`: enrolled, so no enrolment is owed, but carrying no
  // step-up stamp. Without it both copies of the setting can name a page that does not exist.
  it("sends an enrolled visitor carrying no step-up to the page that takes one", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env);
    const res = await app.request(authPageRouteMap.account.href(), { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/verify");
  });

  it("names the mandatory factor as the enrolment a settled visitor is bounced from", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await app.request("/auth/enrol/totp", { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/account");
  });
});

describe("the authenticator-app factor", () => {
  const ENROL_PATH = "/auth/enrol/totp";
  const ENROL_BEGIN_PATH = "/auth/enrol/totp/begin";
  const VERIFY_PATH = "/auth/verify";
  // `+` reaches the URI's label percent-encoded, and the label sits beside the `&` separators the page escapes.
  const TOTP_EMAIL = "ada+totp@example.com";
  const ENROL_REFUSAL = "That code did not match. Enter the code your app shows now.";
  const STEP_UP_REFUSAL = `<div data-slot="alert-description" class="text-sm leading-relaxed text-pretty">${ENROL_REFUSAL}</div>`;
  const STEP_UP_THROTTLED =
    '<div data-slot="alert-description" class="text-sm leading-relaxed text-pretty">Too many attempts. Wait a while, then try again.</div>';

  /** An account that has confirmed no second factor, and so owes the mandatory one, signed in without a step-up. */
  async function owing() {
    const fixture = await sqliteEnv([], true, TOTP_EMAIL);
    return { ...fixture, ...(await signedIn(fixture.env)) };
  }

  /** The text of escaped markup, as a browser shows it and an authenticator app reads it. */
  function unescaped(html: string): string {
    return html.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&");
  }

  /** The enrolment form `cookie` is served once its begin button is posted, and the `otpauth://` URI the page then shows beside it. */
  async function enrolmentPage(env: AppEnv, cookie: string): Promise<{ form: string; uri: string }> {
    const unstarted = await (await app.request(ENROL_PATH, { headers: { ...CALLER, cookie } }, env)).text();
    const begin = findElement(unstarted, "form", `action="${ENROL_BEGIN_PATH}"`);
    const begun = await post(ENROL_BEGIN_PATH, env, cookie, readAttribute(begin, "value", 'data-slot="form-csrf"'), formBody(begin, {}));
    expect(begun.headers.get("location")).toBe(ENROL_PATH);
    const html = await (await app.request(ENROL_PATH, { headers: { ...CALLER, cookie } }, env)).text();
    return { form: findElement(html, "form", `action="${ENROL_PATH}"`), uri: unescaped(readInnerMarkup(refOf(html, "code", "totp-uri"))) };
  }

  function enrol(env: AppEnv, cookie: string, form: string, code: string): Promise<Response> {
    return post(ENROL_PATH, env, cookie, readAttribute(form, "value", 'data-slot="form-csrf"'), formBody(form, { code }));
  }

  async function stepUp(env: AppEnv, cookie: string, id: string, code: string): Promise<Response> {
    const token = await issueTestCsrfToken(APP_KEY, VERIFY_PATH, { subject: id });
    return post(VERIFY_PATH, env, cookie, token, challenged({ code }, solve(CHALLENGE.verify)));
  }

  /** `code` with its last digit moved on by one, so it is the right width and certainly not what the app shows. */
  function mistyped(code: string): string {
    return `${code.slice(0, -1)}${(Number(code.at(-1)) + 1) % 10}`;
  }

  /** Whether each authenticator-app row the account holds is confirmed. */
  async function confirmations(db: TestD1): Promise<boolean[]> {
    return (await db.rows<{ confirmed_at: number | null }>("SELECT confirmed_at FROM auth_factors WHERE kind = 'totp-app'")).map(
      (row) => row.confirmed_at !== null,
    );
  }

  function account(env: AppEnv, cookie: string): Promise<Response> {
    return app.request(authPageRouteMap.account.href(), { headers: { ...CALLER, cookie } }, env);
  }

  /** An account that enrolled its app with the code one step back, and has not yet stepped up with it. */
  async function enrolled() {
    const fixture = await owing();
    const { form, uri } = await enrolmentPage(fixture.env, fixture.cookie);
    const codes = await deriveTotpCodes(uri, Date.now());
    const res = await enrol(fixture.env, fixture.cookie, form, codes.previous);
    expect(res.status).toBe(303);
    return { ...fixture, uri, codes };
  }

  it("sends a signed-in visitor who has enrolled no app from the account page to the enrolment page", async () => {
    const { env, cookie, db } = await owing();
    const res = await account(env, cookie);
    await db.dispose();

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(ENROL_PATH);
  });

  it("shows a setup link naming the account, which an authenticator app can read once the page's escaping is undone", async () => {
    const { env, cookie, db } = await owing();
    const { uri } = await enrolmentPage(env, cookie);
    await db.dispose();
    const parsed = new URL(uri);

    expect(parsed.protocol).toBe("otpauth:");
    expect(decodeURIComponent(parsed.pathname)).toBe(`/${parsed.searchParams.get("issuer")}:${TOTP_EMAIL}`);
    expect(parsed.searchParams.get("secret")).toMatch(/^[A-Z2-7]+=*$/);
  });

  // Read per request, so a name config holds reaches the link rather than one fixed when the module loaded.
  it("names the issuer config holds, read when the page is served", async () => {
    const { env, cookie, db } = await owing();
    const read = configStore.get.bind(configStore);
    const renamed = spyOn(configStore, "get").mockImplementation((bindings) => {
      const config = read(bindings);
      return { ...config, auth: { ...config.auth, rpName: "Renamed Studio" } };
    });
    try {
      const { uri } = await enrolmentPage(env, cookie);
      expect(new URL(uri).searchParams.get("issuer")).toBe("Renamed Studio");
    } finally {
      renamed.mockRestore();
      await db.dispose();
    }
  });

  it("confirms the enrolment for the code the app showed one step back, and sends the visitor on to step up", async () => {
    const { env, cookie, db } = await owing();
    const { form, uri } = await enrolmentPage(env, cookie);
    const res = await enrol(env, cookie, form, (await deriveTotpCodes(uri, Date.now())).previous);
    const confirmed = await confirmations(db);
    await db.dispose();

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(VERIFY_PATH);
    expect(confirmed).toEqual([true]);
  });

  it("refuses a mistyped enrolment code with 422 and the field error, leaving the enrolment unconfirmed", async () => {
    const { env, cookie, db } = await owing();
    const { form, uri } = await enrolmentPage(env, cookie);
    const res = await enrol(env, cookie, form, mistyped((await deriveTotpCodes(uri, Date.now())).current));
    const html = await res.text();
    const confirmed = await confirmations(db);
    await db.dispose();

    expect(res.status).toBe(422);
    expect(findElement(html, "p", 'data-slot="field-error"')).toBe(fieldRefusal(ENROL_REFUSAL, "code"));
    expect(confirmed).toEqual([false]);
  });

  it("refuses an enrolment code three steps old with 422 and the field error, leaving the enrolment unconfirmed", async () => {
    const { env, cookie, db } = await owing();
    const { form, uri } = await enrolmentPage(env, cookie);
    const res = await enrol(env, cookie, form, (await deriveTotpCodes(uri, Date.now() - 90_000)).current);
    const html = await res.text();
    const confirmed = await confirmations(db);
    await db.dispose();

    expect(res.status).toBe(422);
    expect(findElement(html, "p", 'data-slot="field-error"')).toBe(fieldRefusal(ENROL_REFUSAL, "code"));
    expect(confirmed).toEqual([false]);
  });

  it("steps up for the code the app shows now, sending a visitor with no recovery codes to make some, and opens the account page", async () => {
    const { env, cookie, id, db, codes } = await enrolled();
    const before = await account(env, cookie);
    const res = await stepUp(env, cookie, id, codes.current);
    const after = await account(env, sessionCookieAfter(res, cookie));
    const html = await after.text();
    await db.dispose();

    expect(before.status).toBe(303);
    expect(before.headers.get("location")).toBe(VERIFY_PATH);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/account/recovery-codes");
    expect(after.status).toBe(200);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Your account</h1>');
  });

  it("refuses a step-up replaying the code the enrolment spent, with 422 and the redacted alert, and the account page stays shut", async () => {
    const { env, cookie, id, db, codes } = await enrolled();
    const res = await stepUp(env, cookie, id, codes.previous);
    const html = await res.text();
    const after = await account(env, cookie);
    await db.dispose();

    expect(res.status).toBe(422);
    expect(alertDescriptionOf(html)).toBe(STEP_UP_REFUSAL);
    expect(after.status).toBe(303);
    expect(after.headers.get("location")).toBe(VERIFY_PATH);
  });

  it("refuses a mistyped step-up code with 422 and the redacted alert, and the account page stays shut", async () => {
    const { env, cookie, id, db, codes } = await enrolled();
    const res = await stepUp(env, cookie, id, mistyped(codes.current));
    const html = await res.text();
    const after = await account(env, cookie);
    await db.dispose();

    expect(res.status).toBe(422);
    expect(alertDescriptionOf(html)).toBe(STEP_UP_REFUSAL);
    expect(after.status).toBe(303);
    expect(after.headers.get("location")).toBe(VERIFY_PATH);
  });

  it("refuses a step-up past the factor's five-guess budget with 429, the throttle alert and Retry-After of its lockout, even for the right code", async () => {
    const { env, cookie, id, db, codes } = await enrolled();
    const wrong = [];
    for (let attempt = 0; attempt < 5; attempt += 1) wrong.push((await stepUp(env, cookie, id, mistyped(codes.current))).status);
    const res = await stepUp(env, cookie, id, codes.current);
    const html = await res.text();
    const after = await account(env, cookie);
    await db.dispose();

    expect(wrong).toEqual([422, 422, 422, 422, 422]);
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe(String(AUTH_TOTP_LOCKOUT_MS / 1000));
    expect(alertDescriptionOf(html)).toBe(STEP_UP_THROTTLED);
    expect(after.status).toBe(303);
    expect(after.headers.get("location")).toBe(VERIFY_PATH);
  });

  it("refuses a step-up code three steps old with 422 and the redacted alert, and the account page stays shut", async () => {
    const { env, cookie, id, db, uri } = await enrolled();
    const res = await stepUp(env, cookie, id, (await deriveTotpCodes(uri, Date.now() - 90_000)).current);
    const html = await res.text();
    const after = await account(env, cookie);
    await db.dispose();

    expect(res.status).toBe(422);
    expect(alertDescriptionOf(html)).toBe(STEP_UP_REFUSAL);
    expect(after.status).toBe(303);
    expect(after.headers.get("location")).toBe(VERIFY_PATH);
  });
});

describe("the JSON enrolment ceremony group", () => {
  it("refuses an anonymous finish with JSON and never a redirect", async () => {
    const { env } = authEnv();
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, ENROL_FINISH_PATH, { subject: id });
    const res = await post(ENROL_FINISH_PATH, env, cookie, token, "{}", "application/json");
    expect(res.status).toBe(401);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(await res.text()).toBe(NOT_SIGNED_IN);
  });

  it("admits a signed-in visitor who genuinely owes an enrolment", async () => {
    const { env } = authEnv();
    const { cookie, id } = await signedIn(env);
    const token = await issueTestCsrfToken(APP_KEY, ENROL_FINISH_PATH, { subject: id });
    const res = await post(ENROL_FINISH_PATH, env, cookie, token, "{}", "application/json");
    expect(res.status).toBe(400);
    expect(await res.text()).toBe(CEREMONY_REFUSED);
  });

  it("refuses a visitor owing a step-up rather than letting them enrol around it", async () => {
    const { env } = authEnv({ factors: ["totp-app"] });
    const { cookie, id } = await signedIn(env);
    const token = await issueTestCsrfToken(APP_KEY, ENROL_FINISH_PATH, { subject: id });
    const res = await post(ENROL_FINISH_PATH, env, cookie, token, "{}", "application/json");
    expect(res.status).toBe(403);
    expect(await res.text()).toBe(STEP_UP_OWED);
  });

  it("refuses a settled visitor with JSON", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie, id } = await signedIn(env, true);
    const token = await issueTestCsrfToken(APP_KEY, ENROL_FINISH_PATH, { subject: id });
    const res = await post(ENROL_FINISH_PATH, env, cookie, token, "{}", "application/json");
    expect(res.status).toBe(403);
    expect(await res.text()).toBe(NOTHING_OWED);
  });

  it("refuses an anonymous finish carrying no CSRF token with the ceremony's problem+json 400, before the auth guard could answer not signed in", async () => {
    const { env } = authEnv();
    const { cookie } = await anonymous(env);
    const res = await app.request(
      ENROL_FINISH_PATH,
      { method: "POST", headers: { ...BROWSER_POST, cookie, "content-type": "application/json" }, body: "{}" },
      env,
    );
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toBe("application/problem+json; charset=utf-8");
    expect(await res.text()).toBe('{"type":"about:blank","title":"Bad Request","status":400}');
  });
});

describe("requireAdmin on /admin", () => {
  async function nonAdminRefusal(): Promise<Response> {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    return app.request("/admin/users", { headers: { ...CALLER, cookie } }, env);
  }

  it("refuses a signed-in non-admin the user list with the administrators-only page", async () => {
    const res = await nonAdminRefusal();
    const html = await res.text();

    expect(res.status).toBe(403);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(findElement(html, "title")).toBe("<title>Administrators only — Forge Studio</title>");
    expect(findElement(html, "meta", 'name="robots"')).toBe('<meta name="robots" content="noindex">');
    expect(readInnerMarkup(headingOf(html))).toBe("Administrators only");
  });

  it("offers the refused non-admin a link to their own account page", async () => {
    const link = refOf(await (await nonAdminRefusal()).text(), "a", "admin-forbidden-account");

    expect(readAttribute(link, "href")).toBe("/account");
    expect(readInnerMarkup(link)).toBe("Go to your account");
  });

  it("renders the refusal inside this app's chrome, navbar included", async () => {
    expect(readAttributes(await (await nonAdminRefusal()).text(), 'data-slot="navbar"')).toEqual(PRIMARY_NAV);
  });

  it("carries the security headers onto the administrators-only page", async () => {
    const res = await nonAdminRefusal();

    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("sends an anonymous visitor to sign in rather than to the administrators-only page", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const res = await app.request("/admin/users", { headers: CALLER }, env);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`/auth/signin?next=${encodeURIComponent("/admin/users")}`);
    expect(await res.text()).toBe("");
  });

  it("admits an admin to the user list", async () => {
    const { env } = authEnv({ factors: SETTLED, admin: true });
    const { cookie } = await signedIn(env, true);
    const res = await app.request("/admin/users", { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(200);
    expect(headingOf(await res.text())).toBe('<h1 class="text-xl font-semibold text-foreground">Users</h1>');
  });
});

describe("the administrator approval on the first-admin claim", () => {
  const APPROVAL_PATH = "/auth/approve";
  const ELEVATE_PATH = "/admin/elevate";
  const PROMPT_FOR_ELEVATE = `${APPROVAL_PATH}?next=${encodeURIComponent(ELEVATE_PATH)}`;

  async function approve(
    env: AppEnv,
    cookie: string,
    id: string,
    code: string,
    query = "",
    challenge = solve(CHALLENGE.approval),
  ): Promise<Response> {
    const token = await issueTestCsrfToken(APP_KEY, APPROVAL_PATH, { subject: id });
    return post(`${APPROVAL_PATH}${query}`, env, cookie, token, challenged({ code }, challenge));
  }

  /** The session cookie the approval rotated to, since presenting the code regenerates the session id. */
  function rotated(res: Response): string {
    return (res.headers.get("set-cookie") ?? "").split(";")[0] as string;
  }

  async function approvedClaim() {
    const claim = await claimEnv();
    const { cookie, id } = await signedIn(claim.env, true);
    const approved = await approve(claim.env, cookie, id, ADMIN_APPROVAL_CODE, `?next=${encodeURIComponent(ELEVATE_PATH)}`);
    return { ...claim, approved, before: cookie, after: rotated(approved) };
  }

  it("sends a settled non-admin asking for the claim to the prompt, carrying the claim as the return path", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await app.request(ELEVATE_PATH, { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(PROMPT_FOR_ELEVATE);
  });

  it("refuses a confirmed claim from a session that never presented the code, granting nothing", async () => {
    const { env, db } = await claimEnv();
    const { cookie, id } = await signedIn(env, true);
    const token = await issueTestCsrfToken(APP_KEY, ELEVATE_PATH, { subject: id });
    const res = await post(ELEVATE_PATH, env, cookie, token, new URLSearchParams({ confirm: "yes" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(APPROVAL_PATH);
    expect(await isAdmin(db)).toBe(false);
    await db.dispose();
  });

  it("refuses a wrong code with 422 and a field error, and the claim stays behind the prompt", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie, id } = await signedIn(env, true);
    const res = await approve(env, cookie, id, `${ADMIN_APPROVAL_CODE}x`);
    expect(res.status).toBe(422);
    expect(findElement(await res.text(), "p", 'data-slot="field-error"')).toBe(
      `<p data-slot="field-error" class="text-sm font-normal text-destructive-text" id="field-code-error">${APPROVAL_REFUSAL}</p>`,
    );
    const after = await app.request(ELEVATE_PATH, { headers: { ...CALLER, cookie } }, env);
    expect(after.status).toBe(302);
    expect(after.headers.get("location")).toBe(PROMPT_FOR_ELEVATE);
  });

  it("sends the right code back to the page the visitor was stopped on", async () => {
    const { approved, db } = await approvedClaim();
    expect(approved.status).toBe(303);
    expect(approved.headers.get("location")).toBe(ELEVATE_PATH);
    await db.dispose();
  });

  // Cookie storage holds no record the rotation could delete, so the old cookie stays signed in;
  // what it must not carry is the approval.
  it("leaves the pre-approval cookie unapproved, so it is sent back to the prompt", async () => {
    const { env, before, db } = await approvedClaim();
    const res = await app.request(ELEVATE_PATH, { headers: { ...CALLER, cookie: before } }, env);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(PROMPT_FOR_ELEVATE);
    await db.dispose();
  });

  it("admits the rotated session to the claim page", async () => {
    const { env, after, db } = await approvedClaim();
    const res = await app.request(ELEVATE_PATH, { headers: { ...CALLER, cookie: after } }, env);
    expect(res.status).toBe(200);
    expect(headingOf(await res.text())).toBe('<h1 class="text-xl">Claim the administrator role</h1>');
    await db.dispose();
  });

  it("grants the administrator role to an approved session that submits the claim form", async () => {
    const { env, after, db } = await approvedClaim();
    const page = await app.request(ELEVATE_PATH, { headers: { ...CALLER, cookie: after } }, env);
    const form = findElement(await page.text(), "form", `action="${ELEVATE_PATH}"`);
    const res = await app.request(ELEVATE_PATH, { method: "POST", headers: { ...BROWSER_POST, cookie: after }, body: formBody(form) }, env);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/users");
    expect(await isAdmin(db)).toBe(true);
    await db.dispose();
  });

  it("refuses a code submitted with no CSRF token", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await app.request(
      APPROVAL_PATH,
      { method: "POST", headers: { ...BROWSER_POST, cookie }, body: challenged({ code: ADMIN_APPROVAL_CODE }, solve(CHALLENGE.approval)) },
      env,
    );
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  it("refuses a code posted from another origin", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie, id } = await signedIn(env, true);
    const token = await issueTestCsrfToken(APP_KEY, APPROVAL_PATH, { subject: id });
    const res = await app.request(
      APPROVAL_PATH,
      {
        method: "POST",
        headers: { ...BROWSER_POST, Origin: "https://attacker.example", "Sec-Fetch-Site": "cross-site", cookie, "X-CSRF-Token": token },
        body: challenged({ code: ADMIN_APPROVAL_CODE }, solve(CHALLENGE.approval)),
      },
      env,
    );
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  it("refuses a code the limiter has run out of budget for", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const limited = { ...env, RATE_LIMITER: { limit: async () => ({ success: false }) } } as unknown as AppEnv;
    const { cookie, id } = await signedIn(env, true);
    const res = await approve(limited, cookie, id, ADMIN_APPROVAL_CODE);
    expect(res.status).toBe(429);
    expect(await res.text()).toBe("Too many requests. Please try again later.");
  });

  it("serves the prompt to a signed-in non-admin", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await app.request(APPROVAL_PATH, { headers: { ...CALLER, cookie } }, env);
    expect(res.status).toBe(200);
    expect(headingOf(await res.text())).toBe('<h1 class="text-xl">Administrator approval</h1>');
  });

  it("keys the prompt by the caller's address alone, the budget the sign-in POSTs share", async () => {
    const keys: string[] = [];
    const { env } = authEnv({ factors: SETTLED });
    const recorded = {
      ...env,
      RATE_LIMITER: { limit: async ({ key }: { key: string }) => (keys.push(key), { success: true }) },
    } as unknown as AppEnv;
    const { cookie } = await signedIn(env, true);
    const res = await app.request(APPROVAL_PATH, { headers: { ...CALLER, cookie } }, recorded);
    expect(res.status).toBe(200);
    expect(keys).toEqual([CALLER_IP]);
  });

  it("answers 503 to a prompt request carrying no CF-Connecting-IP, and never asks the limiter", async () => {
    const keys: string[] = [];
    const { env } = authEnv({ factors: SETTLED });
    const recorded = {
      ...env,
      RATE_LIMITER: { limit: async ({ key }: { key: string }) => (keys.push(key), { success: true }) },
    } as unknown as AppEnv;
    const { cookie } = await signedIn(env, true);
    const res = await app.request(APPROVAL_PATH, { headers: { cookie } }, recorded);
    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
    expect(keys).toEqual([]);
  });
});

describe("the auth csrf policy on the account prefix", () => {
  const REVOKE_OTHERS_PATH = "/account/sessions/revoke-others";

  function revokeOthers(env: AppEnv, cookie: string, token: string): Promise<Response> {
    return app.request(REVOKE_OTHERS_PATH, { method: "POST", headers: { ...BROWSER_POST, cookie, "X-CSRF-Token": token } }, env);
  }

  function opensAccount(env: AppEnv, cookie: string): Promise<boolean> {
    return app.request(authPageRouteMap.account.href(), { headers: { ...CALLER, cookie } }, env).then((res) => res.status === 200);
  }

  it("refuses a revocation carrying a token minted for another path with a plain 403, revoking nothing", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const mine = await signedIn(env, true);
    const other = await signedIn(env, true);
    const res = await revokeOthers(env, mine.cookie, await issueTestCsrfToken(APP_KEY, "/account/sessions/revoke", { subject: mine.id }));

    expect(res.status).toBe(403);
    expect(res.headers.get("location")).toBeNull();
    expect(await res.text()).toBe("Forbidden");
    expect(await opensAccount(env, other.cookie)).toBe(true);
  });

  it("refuses a revocation carrying a token minted under another session with a plain 403, revoking nothing", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const mine = await signedIn(env, true);
    const other = await signedIn(env, true);
    const res = await revokeOthers(env, mine.cookie, await issueTestCsrfToken(APP_KEY, REVOKE_OTHERS_PATH, { subject: other.id }));

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
    expect(await opensAccount(env, other.cookie)).toBe(true);
  });

  it("refuses a revocation carrying a malformed token with a plain 403", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await revokeOthers(env, cookie, "not-a-token");

    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  it("carries the security headers onto the csrf refusal", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await revokeOthers(env, cookie, "not-a-token");

    expect(res.status).toBe(403);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("admits a revocation carrying a token minted for it under this session, signing the other session out and keeping this one", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const mine = await signedIn(env, true);
    const other = await signedIn(env, true);
    const res = await revokeOthers(env, mine.cookie, await issueTestCsrfToken(APP_KEY, REVOKE_OTHERS_PATH, { subject: mine.id }));

    expect(res.status).toBe(303);
    expect(await opensAccount(env, other.cookie)).toBe(false);
    expect(await opensAccount(env, mine.cookie)).toBe(true);
  });
});

describe("the auth csrf policy on the auth prefixes", () => {
  it("refuses a sign-in submission carrying no token", async () => {
    const { env } = authEnv();
    const { cookie } = await anonymous(env);
    const res = await app.request(
      SIGNIN_PATH,
      { method: "POST", headers: { ...BROWSER_POST, cookie }, body: challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin)) },
      env,
    );
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  it("refuses a token minted for a different path", async () => {
    const { env } = authEnv();
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNUP_PATH, { subject: id });
    const res = await post(SIGNIN_PATH, env, cookie, token, challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin)));
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  it("refuses a token minted under another session id", async () => {
    const { env } = authEnv();
    const { cookie } = await anonymous(env);
    const other = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNIN_PATH, { subject: other.id });
    const res = await post(SIGNIN_PATH, env, cookie, token, challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin)));
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  it("admits a path-bound token minted under this session", async () => {
    const { env } = authEnv();
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNIN_PATH, { subject: id });
    const res = await post(SIGNIN_PATH, env, cookie, token, challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin)));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/verify");
  });
});

describe("the auth csrf policy's refusal of a sign-out", () => {
  const SIGNOUT_PATH = "/auth/signout";

  function postBare(path: string, env: AppEnv, headers: Record<string, string>): Promise<Response> {
    return app.request(path, { method: "POST", headers: { ...BROWSER_POST, ...headers } }, env);
  }

  /** Whether `cookie` still opens the account page, read after a refused sign-out to show nothing was signed out. */
  async function stillSignedIn(env: AppEnv, cookie: string): Promise<boolean> {
    return (await app.request(authPageRouteMap.account.href(), { headers: { ...CALLER, cookie } }, env)).status === 200;
  }

  it("sends a sign-out carrying no token to the sign-out confirmation page, leaving the visitor signed in", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await postBare(SIGNOUT_PATH, env, { cookie });

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(SIGNOUT_PATH);
    expect(await res.text()).toBe("");
    expect(await stillSignedIn(env, cookie)).toBe(true);
  });

  it("sends a sign-out carrying a token minted for another path to the confirmation page, leaving the visitor signed in", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie, id } = await signedIn(env, true);
    const token = await issueTestCsrfToken(APP_KEY, SIGNIN_PATH, { subject: id });
    const res = await postBare(SIGNOUT_PATH, env, { cookie, "X-CSRF-Token": token });

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(SIGNOUT_PATH);
    expect(await stillSignedIn(env, cookie)).toBe(true);
  });

  it("sends a sign-out carrying a token minted under another session to the confirmation page", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const other = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNOUT_PATH, { subject: other.id });
    const res = await postBare(SIGNOUT_PATH, env, { cookie, "X-CSRF-Token": token });

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(SIGNOUT_PATH);
  });

  it("sends an htmx sign-out carrying no token to the confirmation page by HX-Redirect", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await postBare(SIGNOUT_PATH, env, { cookie, "HX-Request": "true" });

    expect(res.status).toBe(204);
    expect(res.headers.get("hx-redirect")).toBe(SIGNOUT_PATH);
    expect(res.headers.get("location")).toBeNull();
  });

  it("sends a sign-out from a browser holding no session cookie to the confirmation page, under the session minted for it", async () => {
    const { env } = authEnv();
    const res = await postBare(SIGNOUT_PATH, env, {});

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(SIGNOUT_PATH);
  });

  it("refuses a token-less POST to the site-data sign-out with a plain 403, since only the sign-out path redirects", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await postBare("/auth/signout/site-data", env, { cookie });

    expect(res.status).toBe(403);
    expect(res.headers.get("location")).toBeNull();
    expect(await res.text()).toBe("Forbidden");
  });

  it("refuses a token-less revocation of the other sessions with a plain 403, leaving the visitor signed in", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie } = await signedIn(env, true);
    const res = await postBare("/account/sessions/revoke-others", env, { cookie });

    expect(res.status).toBe(403);
    expect(res.headers.get("location")).toBeNull();
    expect(await res.text()).toBe("Forbidden");
    expect(await stillSignedIn(env, cookie)).toBe(true);
  });

  it("signs out a sign-out carrying a token minted for it under this session", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie, id } = await signedIn(env, true);
    const token = await issueTestCsrfToken(APP_KEY, SIGNOUT_PATH, { subject: id });
    const res = await postBare(SIGNOUT_PATH, env, { cookie, "X-CSRF-Token": token });

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(SIGNIN_PATH);
    expect(await stillSignedIn(env, cookie)).toBe(false);
  });

  it("destroys the session on sign-out, expiring its cookie rather than rotating it to a new id", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie, id } = await signedIn(env, true);
    const token = await issueTestCsrfToken(APP_KEY, SIGNOUT_PATH, { subject: id });
    const res = await postBare(SIGNOUT_PATH, env, { cookie, "X-CSRF-Token": token });

    expect(res.headers.getSetCookie().filter((line) => line.startsWith("__Host-session="))).toEqual([
      "__Host-session=; HttpOnly; Max-Age=0; Path=/; SameSite=Lax; Secure",
    ]);
  });
});

describe("what a failed sign-in writes to the app's own log channels", () => {
  async function failedSignin() {
    let armed = false;
    const { env } = authEnv({ failOn: storeDown("auth_users", () => armed) });
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNIN_PATH, { subject: id });
    const { via, records } = capturedApp();
    armed = true;
    const res = await post(SIGNIN_PATH, env, cookie, token, challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin)), undefined, via);
    return { res, records, failed: records.filter((record) => record.message === "auth.signin.issue.failed") };
  }

  it("answers the visitor as though the code went out", async () => {
    const { res } = await failedSignin();

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/verify");
  });

  it("writes the store failure once, through the request logger, under the response's request id", async () => {
    const { res, failed } = await failedSignin();

    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({
      level: "error",
      prefix: "request",
      data: { requestId: res.headers.get("x-request-id"), thrown: { type: "AuthStoreError" } },
    });
  });

  it("puts the submitted address on no record of that request (BOUNDARIES §4a)", async () => {
    const { records } = await failedSignin();

    expect(records.map((record) => record.message)).toEqual(["auth.signin.issue.failed", "request.completed"]);
    expect(JSON.stringify(records)).not.toContain(USER_EMAIL);
  });
});

describe("what a sign-in code logs on the production app", () => {
  async function signinLog(): Promise<string[]> {
    // `claimEnv`, not `authEnv`: the OTP state store is D1, and its cooldown upsert is SQL that only
    // the real SQLite fixture executes — `createFakeAuthD1` refuses it, so no code is ever issued.
    const { env } = await claimEnv();
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNIN_PATH, { subject: id });
    const { via, records } = capturedApp();
    // The notifier runs inside the promise `signin.request` hands to `waitUntil`, so an undrained
    // context asserts against a record that was never written.
    const { executionCtx, drain } = collectExecutionContext();
    const res = await via.fetch(
      buildRequest(SIGNIN_PATH, {
        baseUrl: SITE_ORIGIN,
        method: "POST",
        headers: { ...BROWSER_POST, cookie, "X-CSRF-Token": token },
        body: challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin, SITE_HOSTNAME)),
      }),
      env,
      executionCtx,
    );
    expect(res.status).toBe(303);
    await drain();
    return records.filter((record) => record.message === "auth.notify").map((record) => JSON.stringify(record));
  }

  it("the production entry writes the notifier's line, so the absences below are suppression rather than silence", async () => {
    const logged = await signinLog();

    expect(logged).toHaveLength(1);
    expect(logged.join("\n")).toContain("otp");
  });

  it("the production entry writes neither the address nor the code", async () => {
    const line = (await signinLog()).join("\n");

    expect(line).not.toContain(USER_EMAIL);
    expect(line).not.toMatch(/\b\d{6}\b/);
  });
});

// The auth group declares no guards of its own, so both policies reach the route through a sibling
// field — and a group expanded by its middleware list alone carries neither.
describe("the auth group's origin and rate-limit policies", () => {
  it("refuses a sign-in posted from another origin", async () => {
    const { env } = authEnv();
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNIN_PATH, { subject: id });
    const res = await app.request(
      SIGNIN_PATH,
      {
        method: "POST",
        headers: { ...BROWSER_POST, Origin: "https://attacker.example", "Sec-Fetch-Site": "cross-site", cookie, "X-CSRF-Token": token },
        body: challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin)),
      },
      env,
    );
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Forbidden");
  });

  it("refuses a sign-in the limiter has run out of budget for", async () => {
    const { env } = authEnv();
    const limited = { ...env, RATE_LIMITER: { limit: async () => ({ success: false }) } } as unknown as AppEnv;
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNIN_PATH, { subject: id });
    const res = await post(SIGNIN_PATH, limited, cookie, token, challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin)));
    expect(res.status).toBe(429);
    expect(await res.text()).toBe("Too many requests. Please try again later.");
  });
});

describe("the auth group's pipeline on a sign-in POST", () => {
  /** A sign-in posted under a fresh anonymous session with a valid token, carrying `headers` in place of the caller's. */
  async function signin(env: AppEnv, body: URLSearchParams, headers: Record<string, string> = BROWSER_POST) {
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNIN_PATH, { subject: id });
    return app.request(SIGNIN_PATH, { method: "POST", headers: { ...headers, cookie, "X-CSRF-Token": token }, body }, env);
  }

  function withoutLimiter(): AppEnv {
    const { RATE_LIMITER: _absent, ...env } = authEnv().env as unknown as Record<string, unknown>;
    return env as unknown as AppEnv;
  }

  it("answers 503 on the production entry when the RATE_LIMITER binding is absent", async () => {
    const res = await signin(withoutLimiter(), challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin)));

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
  });

  it("refuses an undeclared field with 422 and the page's generic refusal", async () => {
    const res = await signin(authEnv().env, challenged({ email: USER_EMAIL, role: "admin" }, solve(CHALLENGE.signin)));

    expect(res.status).toBe(422);
    expect(findElement(await res.text(), "p", 'data-slot="field-error"')).toBe(
      fieldRefusal("We could not read that. Please check the form and try again."),
    );
  });

  it("refuses a duplicated email key with 422 rather than taking either address", async () => {
    const body = challenged({}, solve(CHALLENGE.signin));
    body.append("email", USER_EMAIL);
    body.append("email", UNKNOWN_EMAIL);
    const res = await signin(authEnv().env, body);

    expect(res.status).toBe(422);
    expect(findElement(await res.text(), "p", 'data-slot="field-error"')).toBe(
      fieldRefusal("Enter an email address in the form name@example.com."),
    );
  });

  it("refuses an inherited name with 422 and the page's generic refusal, polluting nothing", async () => {
    const body = challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin));
    body.append("__proto__", "polluted");
    const res = await signin(authEnv().env, body);

    expect(res.status).toBe(422);
    expect(findElement(await res.text(), "p", 'data-slot="field-error"')).toBe(
      fieldRefusal("We could not read that. Please check the form and try again."),
    );
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });
});

// Every other mutation case pre-persists a session, which a real first-time visitor has not — so
// this is what proves the `Set-Cookie` from the minting GET carries that session into the POST.
describe("a first-time visitor with no session at all", () => {
  it("accepts the sign-up its own signed-out page rendered", async () => {
    const { env } = authEnv();
    const page = await app.request(SIGNUP_PATH, { headers: CALLER }, env);
    const html = await page.text();
    const cookie = (page.headers.get("set-cookie") ?? "").split(";")[0] as string;

    expect(cookie).toStartWith("__Host-session=");

    const token = readAttribute(html, "value", 'data-slot="form-csrf"');
    const res = await post(SIGNUP_PATH, env, cookie, token, challenged(formBody(html, { email: UNKNOWN_EMAIL }), solve(CHALLENGE.signup)));

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/verify");
  });

  it("accepts the sign-up when the next request arrives under a fresh env with the same secrets", async () => {
    const { env } = authEnv();
    const page = await app.request(SIGNUP_PATH, { headers: CALLER }, env);
    const html = await page.text();
    const cookie = (page.headers.get("set-cookie") ?? "").split(";")[0] as string;
    const token = readAttribute(html, "value", 'data-slot="form-csrf"');
    const res = await post(
      SIGNUP_PATH,
      { ...env } as AppEnv,
      cookie,
      token,
      challenged(formBody(html, { email: UNKNOWN_EMAIL }), solve(CHALLENGE.signup)),
    );

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/verify");
  });
});

describe("sign-up enumeration parity", () => {
  it("answers a known and an unknown address with the same status and body", async () => {
    const known = authEnv();
    const knownSession = await anonymous(known.env);
    const knownToken = await issueTestCsrfToken(APP_KEY, SIGNUP_PATH, { subject: knownSession.id });
    const first = await post(SIGNUP_PATH, known.env, knownSession.cookie, knownToken, challenged({ email: USER_EMAIL }, solve(CHALLENGE.signup)));

    const unknown = authEnv();
    const unknownSession = await anonymous(unknown.env);
    const unknownToken = await issueTestCsrfToken(APP_KEY, SIGNUP_PATH, { subject: unknownSession.id });
    const second = await post(
      SIGNUP_PATH,
      unknown.env,
      unknownSession.cookie,
      unknownToken,
      challenged({ email: UNKNOWN_EMAIL }, solve(CHALLENGE.signup)),
    );

    expect(second.status).toBe(first.status);
    expect(second.headers.get("location")).toBe(first.headers.get("location"));
    expect(await second.text()).toBe(await first.text());
  });
});

describe("the Turnstile challenge on the anonymous auth forms and the approval prompt", () => {
  const VERIFY_PATH = "/auth/verify";
  const RESEND_PATH = "/auth/verify/resend";
  const APPROVAL_PATH = "/auth/approve";
  const VERIFY_HEADING = '<h1 class="text-xl">Confirm it&#39;s you</h1>';

  /** `body` posted to `path` under a fresh pending sign-in, with a CSRF token minted for that path and session. */
  async function anonymousPost(env: AppEnv, path: string, body: URLSearchParams): Promise<Response> {
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, path, { subject: id });
    return post(path, env, cookie, token, body);
  }

  async function signin(body: URLSearchParams): Promise<Response> {
    const { env } = authEnv();
    return anonymousPost(env, SIGNIN_PATH, body);
  }

  it("admits a sign-in whose token siteverify confirms for the sign-in form, sending it the secret, the token and the caller's address", async () => {
    const sent: unknown[] = [];
    const stub = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (input.toString() === SITEVERIFY_URL) sent.push(JSON.parse(String(init?.body)));
      return stub(input, init);
    }) as typeof globalThis.fetch;
    let res: Response;
    try {
      res = await signin(challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin)));
    } finally {
      globalThis.fetch = stub;
    }

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/verify");
    expect(sent).toEqual([{ secret: CONFIG_ENV.TURNSTILE_SECRET_KEY, response: solve(CHALLENGE.signin), remoteip: CALLER_IP }]);
  });

  it("refuses a sign-in carrying no token with 422, re-rendering the form with the challenge refusal", async () => {
    const res = await signin(new URLSearchParams({ email: USER_EMAIL }));
    const html = await res.text();

    expect(res.status).toBe(422);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Sign in</h1>');
    expect(findElement(html, "p", 'data-slot="field-error"')).toBe(fieldRefusal(CHALLENGE_REFUSAL));
  });

  it("refuses a sign-in whose token siteverify does not confirm with 422 and the challenge refusal", async () => {
    const res = await signin(challenged({ email: USER_EMAIL }, "never-solved"));
    const html = await res.text();

    expect(res.status).toBe(422);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Sign in</h1>');
    expect(findElement(html, "p", 'data-slot="field-error"')).toBe(fieldRefusal(CHALLENGE_REFUSAL));
  });

  it("refuses a sign-in whose token was solved for the sign-up form with 422 and the challenge refusal", async () => {
    const res = await signin(challenged({ email: USER_EMAIL }, solve(CHALLENGE.signup)));
    const html = await res.text();

    expect(res.status).toBe(422);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Sign in</h1>');
    expect(findElement(html, "p", 'data-slot="field-error"')).toBe(fieldRefusal(CHALLENGE_REFUSAL));
  });

  it("fails a sign-in under Cloudflare's testing secret on the production entry with a 500, before calling siteverify", async () => {
    const { env } = authEnv();
    const { cookie, id } = await anonymous(env);
    const token = await issueTestCsrfToken(APP_KEY, SIGNIN_PATH, { subject: id });
    const testing = { ...env, TURNSTILE_SECRET_KEY: TURNSTILE_TESTING_ENV.TURNSTILE_SECRET_KEY } as unknown as AppEnv;
    const body = challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin));
    const called: string[] = [];
    const stub = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      called.push(input.toString());
      return stub(input, init);
    }) as typeof globalThis.fetch;
    let res: Response;
    try {
      res = await app.request(SIGNIN_PATH, { method: "POST", headers: { ...BROWSER_POST, cookie, "X-CSRF-Token": token }, body }, testing);
    } finally {
      globalThis.fetch = stub;
    }

    expect(res.status).toBe(500);
    expect(called).not.toContain(SITEVERIFY_URL);
  });

  it("refuses a sign-in whose token was solved on another site with 422 and the challenge refusal", async () => {
    const res = await signin(challenged({ email: USER_EMAIL }, solve(CHALLENGE.signin, "attacker.example")));
    const html = await res.text();

    expect(res.status).toBe(422);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Sign in</h1>');
    expect(findElement(html, "p", 'data-slot="field-error"')).toBe(fieldRefusal(CHALLENGE_REFUSAL));
  });

  it("refuses a sign-up whose token was solved for the sign-in form with 422 and the challenge refusal", async () => {
    const { env } = authEnv();
    const res = await anonymousPost(env, SIGNUP_PATH, challenged({ email: UNKNOWN_EMAIL }, solve(CHALLENGE.signin)));
    const html = await res.text();

    expect(res.status).toBe(422);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Create an account</h1>');
    expect(findElement(html, "p", 'data-slot="field-error"')).toBe(fieldRefusal(CHALLENGE_REFUSAL));
  });

  it("refuses a code whose token was solved for the resend form with 422 and the challenge refusal under the code field", async () => {
    const { env } = authEnv();
    const res = await anonymousPost(env, VERIFY_PATH, challenged({ code: "123456" }, solve(CHALLENGE.resend)));
    const html = await res.text();

    expect(res.status).toBe(422);
    expect(headingOf(html)).toBe(VERIFY_HEADING);
    expect(findElement(html, "p", 'data-slot="field-error"')).toBe(fieldRefusal(CHALLENGE_REFUSAL, "code"));
  });

  it("lets a code whose token was solved for the code form through to the code check", async () => {
    const { env, db } = await claimEnv();
    const res = await anonymousPost(env, VERIFY_PATH, challenged({ code: "123456" }, solve(CHALLENGE.verify)));
    const html = await res.text();
    await db.dispose();

    expect(res.status).toBe(422);
    expect(alertDescriptionOf(html)).toBe(`<div data-slot="alert-description" class="text-sm leading-relaxed text-pretty">${UNRECOGNISED}</div>`);
  });

  it("refuses a resend whose token was solved for the code form with 422 and the challenge refusal, re-rendering the verify page and sending nowhere", async () => {
    const { env } = authEnv();
    const res = await anonymousPost(env, RESEND_PATH, challenged({}, solve(CHALLENGE.verify)));
    const html = await res.text();

    expect(res.status).toBe(422);
    expect(res.headers.get("location")).toBeNull();
    expect(headingOf(html)).toBe(VERIFY_HEADING);
    expect(alertDescriptionOf(html)).toBe(
      `<div data-slot="alert-description" class="text-sm leading-relaxed text-pretty">${CHALLENGE_REFUSAL}</div>`,
    );
  });

  it("admits a resend whose token was solved for the resend form, sending the visitor back to the verify page", async () => {
    const { env, db } = await claimEnv();
    const before = Date.now();
    const res = await anonymousPost(env, RESEND_PATH, challenged({}, solve(CHALLENGE.resend)));
    const after = Date.now();
    await db.dispose();
    const location = res.headers.get("location") ?? "";
    const resentAt = Number(new URL(location, SITE_ORIGIN).searchParams.get("resent"));

    expect(res.status).toBe(303);
    expect(location.replace(/=\d+$/, "=<ms>")).toBe("/auth/verify?resent=<ms>");
    expect(before <= resentAt && resentAt <= after).toBe(true);
  });

  it("refuses the right administrator code whose token was solved for a sign-in form, and the claim stays behind the prompt", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie, id } = await signedIn(env, true);
    const token = await issueTestCsrfToken(APP_KEY, APPROVAL_PATH, { subject: id });
    const res = await post(APPROVAL_PATH, env, cookie, token, challenged({ code: ADMIN_APPROVAL_CODE }, solve(CHALLENGE.signin)));
    const html = await res.text();

    expect(res.status).toBe(422);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Administrator approval</h1>');
    expect(findElement(html, "p", 'data-slot="field-error"')).toBe(
      `<p data-slot="field-error" class="text-sm font-normal text-destructive-text" id="field-code-error">${APPROVAL_REFUSAL}</p>`,
    );
    const after = await app.request("/admin/elevate", { headers: { ...CALLER, cookie } }, env);
    expect(after.status).toBe(302);
    expect(after.headers.get("location")).toBe(`${APPROVAL_PATH}?next=${encodeURIComponent("/admin/elevate")}`);
  });
});

describe("refusal redaction", () => {
  it("echoes no domain refusal reason from any guarded refusal", async () => {
    const { env } = authEnv({ factors: SETTLED });
    const { cookie, id } = await signedIn(env, true);
    const token = await issueTestCsrfToken(APP_KEY, ENROL_FINISH_PATH, { subject: id });
    let armed = false;
    const down = authEnv({ failOn: storeDown("auth_nonces", () => armed) });
    const linkToken = await emailChangeToken(down.db);
    armed = true;
    const bodies = await Promise.all([
      app.request("/account/passkeys", { headers: CALLER }, env).then((res) => res.text()),
      app.request("/admin/users", { headers: { ...CALLER, cookie } }, env).then((res) => res.text()),
      post(ENROL_FINISH_PATH, env, cookie, token, "{}", "application/json").then((res) => res.text()),
      openLink(env, "not-a-token").then((res) => res.text()),
      submitConfirm(env, { token: "not-a-token" }).then((res) => res.text()),
      submitConfirm(down.env, { token: linkToken }).then((res) => res.text()),
    ]);
    expect(bodies.flatMap((body) => REASON_WORDS.filter((word) => body.includes(word)))).toEqual([]);
  });
});

describe("GET /auth/email-change/confirm", () => {
  // A mail client's link scanner opens the link before its owner does, so the GET only reads it.
  it("renders the move form for a move token and leaves the address where it was", async () => {
    const { env, db } = await claimEnv(false);
    const token = await emailChangeToken(db.binding);
    const res = await openLink(env, token);
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Confirm your new email address</h1>');
    expect(readAttribute(findElement(html, "form"), "action")).toBe(CONFIRM_PATH);
    expect(formBody(html).get("token")).toBe(token);
    expect((await db.rows<{ email: string }>("SELECT email FROM auth_users")).map((row) => row.email)).toEqual([USER_EMAIL]);
    await db.dispose();
  });

  it("renders the approve form for an approve token", async () => {
    const { env, db } = authEnv();
    const res = await openLink(env, await emailChangeToken(db));
    expect(res.status).toBe(200);
    expect(headingOf(await res.text())).toBe('<h1 class="text-xl">Approve the new email address</h1>');
  });

  it("leaves the link usable after any number of opens", async () => {
    const { env, db } = authEnv();
    const token = await emailChangeToken(db);
    await openLink(env, token);
    await openLink(env, token);
    const res = await confirm(env, token);
    expect(res.status).toBe(200);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${FORWARDED}</p>`);
  });

  it("refuses a request carrying no token", async () => {
    const { env } = authEnv();
    const res = await openLink(env);
    expect(res.status).toBe(400);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${REFUSED}</p>`);
  });

  it("refuses a malformed token without echoing why", async () => {
    const { env } = authEnv();
    const res = await openLink(env, " not.a.token ");
    expect(res.status).toBe(400);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${REFUSED}</p>`);
  });

  it("refuses an empty token", async () => {
    const { env } = authEnv();
    const res = await openLink(env, "");
    expect(res.status).toBe(400);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${REFUSED}</p>`);
  });

  it("renders the form for a valid token that a mail client has appended tracking parameters to", async () => {
    const { env, db } = authEnv();
    const token = await emailChangeToken(db);
    const res = await app.request(
      `${CONFIRM_PATH}?utm_source=newsletter&token=${encodeURIComponent(token)}&utm_medium=email`,
      { headers: CALLER },
      env,
    );
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Approve the new email address</h1>');
    expect(formBody(html).get("token")).toBe(token);
  });
});

describe("POST /auth/email-change/confirm", () => {
  // An unverified account gets one link rather than two, and it is the one that moves the row — a
  // write `createFakeAuthD1` reports as changing nothing, so the move runs on the real database.
  it("moves the address for a move token, and asks for a sign-in the move has revoked", async () => {
    const { env, db } = await claimEnv(false);
    const token = await emailChangeToken(db.binding);
    const res = await confirm(env, token);
    expect(res.status).toBe(200);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${MOVED}</p>`);
    expect((await db.rows<{ email: string }>("SELECT email FROM auth_users")).map((row) => row.email)).toEqual([NEW_EMAIL]);
    await db.dispose();
  });

  // A verified account's first link only approves; answering it forwards the moving link to the
  // new address, and the page has to say that one step is left rather than claim the change.
  it("names the address the last link went to for an approve token, and does not claim the change", async () => {
    const { env, db } = authEnv();
    const res = await confirm(env, await emailChangeToken(db));
    expect(res.status).toBe(200);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${FORWARDED}</p>`);
  });

  // The pages name the address on purpose — the holder of this link is the owner who asked for the
  // change. §4a governs the other half: the same address must reach no channel.
  it("names the address on the page and on no record the app logs (BOUNDARIES §4a)", async () => {
    const { env, db } = authEnv();
    const token = await emailChangeToken(db);
    const { via, records } = capturedApp();
    const body = await (await confirm(env, token, via)).text();

    expect(paragraphOf(body)).toBe(`<p class="text-muted-foreground">${FORWARDED}</p>`);
    expect(records.filter((record) => record.message === "request.completed").map((record) => record.data?.["path"])).toEqual([
      CONFIRM_PATH,
      CONFIRM_PATH,
    ]);
    expect(JSON.stringify(records)).not.toContain(NEW_EMAIL);
  });

  // A newer request restamps `email_change_requested_at`, which every earlier link carries and the confirmation checks.
  it("answers 409 with the replaced-link copy for an approve token a newer request superseded, forwarding nothing", async () => {
    const { env, db } = await claimEnv(true);
    const token = await emailChangeToken(db.binding);
    await db.binding.exec("UPDATE auth_users SET email_change_requested_at = email_change_requested_at + 1");
    const res = await confirm(env, token);
    expect(res.status).toBe(409);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${STALE}</p>`);
    await db.dispose();
  });

  it("answers 409 with the replaced-link copy for a move token a newer request superseded, and moves nothing", async () => {
    const { env, db } = await claimEnv(false);
    const token = await emailChangeToken(db.binding);
    await db.binding.exec("UPDATE auth_users SET email_change_requested_at = email_change_requested_at + 1");
    const res = await confirm(env, token);
    expect(res.status).toBe(409);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${STALE}</p>`);
    expect((await db.rows<{ email: string }>("SELECT email FROM auth_users")).map((row) => row.email)).toEqual([USER_EMAIL]);
    await db.dispose();
  });

  it("refuses the same token a second time", async () => {
    const { env, db } = authEnv();
    const token = await emailChangeToken(db);
    await confirm(env, token);
    const res = await confirm(env, token);
    expect(res.status).toBe(400);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${REFUSED}</p>`);
  });

  // The group's shape guard runs ahead of the chain's CSRF verify, so a wrong-shape body is a 415, not a 403.
  it("refuses a JSON body with 415 before verifying its token, and moves nothing", async () => {
    const { env, db } = await claimEnv(false);
    const token = await emailChangeToken(db.binding);
    const { cookie, id } = await anonymous(env);
    const csrf = await issueTestCsrfToken(APP_KEY, CONFIRM_PATH, { subject: id });
    const res = await post(CONFIRM_PATH, env, cookie, csrf, JSON.stringify({ token }), "application/json");
    expect([res.status, await res.text()]).toEqual([415, "Unsupported Media Type"]);
    expect((await db.rows<{ email: string }>("SELECT email FROM auth_users")).map((row) => row.email)).toEqual([USER_EMAIL]);
    await db.dispose();
  });

  it("refuses a post carrying no token", async () => {
    const { env } = authEnv();
    const res = await submitConfirm(env, {});
    expect(res.status).toBe(400);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${REFUSED}</p>`);
  });

  it("refuses a post carrying an empty token", async () => {
    const { env } = authEnv();
    const res = await submitConfirm(env, { token: "" });
    expect(res.status).toBe(400);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${REFUSED}</p>`);
  });

  it("refuses a malformed token without echoing why", async () => {
    const { env } = authEnv();
    const res = await submitConfirm(env, { token: " not.a.token " });
    expect(res.status).toBe(400);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${REFUSED}</p>`);
  });

  it("refuses a post without a CSRF token, leaving the link usable", async () => {
    const { env, db } = authEnv();
    const token = await emailChangeToken(db);
    const { cookie } = await anonymous(env);
    const res = await app.request(
      CONFIRM_PATH,
      { method: "POST", headers: { ...BROWSER_POST, cookie }, body: new URLSearchParams({ token }) },
      env,
    );
    expect(res.status).toBe(403);
    expect(paragraphOf(await (await confirm(env, token)).text())).toBe(`<p class="text-muted-foreground">${FORWARDED}</p>`);
  });

  it("refuses a cross-site post, leaving the link usable", async () => {
    const { env, db } = authEnv();
    const token = await emailChangeToken(db);
    const { cookie, id } = await anonymous(env);
    const csrf = await issueTestCsrfToken(APP_KEY, CONFIRM_PATH, { subject: id });
    const res = await app.request(
      CONFIRM_PATH,
      {
        method: "POST",
        headers: { ...CALLER, Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site", cookie, "X-CSRF-Token": csrf },
        body: new URLSearchParams({ token }),
      },
      env,
    );
    expect(res.status).toBe(403);
    expect(paragraphOf(await (await confirm(env, token)).text())).toBe(`<p class="text-muted-foreground">${FORWARDED}</p>`);
  });

  // Two stores can fail under a valid token, and forge reports them differently: the nonce store as
  // the reason `unavailable`, the user store as an `AuthStoreError`. Neither is the link's fault.
  it("answers 503 rather than a refusal when the nonce store is down", async () => {
    let armed = false;
    const { env, db } = authEnv({ failOn: storeDown("auth_nonces", () => armed) });
    const token = await emailChangeToken(db);
    armed = true;
    const res = await submitConfirm(env, { token });
    expect(res.status).toBe(503);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${UNAVAILABLE}</p>`);
  });

  it("answers 503 rather than a refusal when the user store is down", async () => {
    let armed = false;
    const { env, db } = authEnv({ emailVerifiedAt: null, failOn: storeDown("auth_users", () => armed) });
    const token = await emailChangeToken(db);
    armed = true;
    const res = await submitConfirm(env, { token });
    expect(res.status).toBe(503);
    expect(paragraphOf(await res.text())).toBe(`<p class="text-muted-foreground">${UNAVAILABLE}</p>`);
  });
});

// The route is app-owned and outside forge's guard groups, so its rate limit is a group of this
// app's own — and a token grind is what the limit bounds.
describe("the rate limit on the confirmation route", () => {
  it("refuses to serve on the production entry when the limiter binding is absent", async () => {
    const { RATE_LIMITER: _absent, ...env } = authEnv().env as unknown as Record<string, unknown>;
    const res = await openLink(env as unknown as AppEnv, "not-a-token");
    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
  });

  it("refuses a visit the limiter has run out of budget for, before the token is read", async () => {
    const { env } = authEnv();
    const limited = { ...env, RATE_LIMITER: { limit: async () => ({ success: false }) } } as unknown as AppEnv;
    const res = await openLink(limited, "not-a-token");
    expect(res.status).toBe(429);
    expect(await res.text()).toBe("Too many requests. Please try again later.");
  });
});

// That forge's auth views are placeable: this page renders forge's own sign-in card inside this
// app's chrome, and the email-change confirmation below shares that chrome through no forge renderer.
describe("GET /welcome — forge's sign-in card on a route this app owns", () => {
  it("renders the app's own layout around it, with the app's heading above the card's", async () => {
    const { env } = authEnv();
    const res = await app.request("/welcome", {}, env);
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(headingOf(html)).toBe('<h1 class="font-serif text-3xl font-semibold text-balance">Welcome back</h1>');
    expect(findElement(html, "h2")).toBe('<h2 class="text-xl">Sign in</h2>');
    expect(readAttributes(html, 'data-slot="navbar"')).toEqual(PRIMARY_NAV);
  });

  // The token an embedded form carries is worth nothing unless the guarded path it posts to accepts
  // it, so this drives the submission rather than comparing two tokens minted under two sessions.
  it("mints a token the mounted sign-in path accepts, on the action that path serves", async () => {
    const { env } = authEnv();
    const { cookie } = await anonymous(env);
    const html = await (await app.request("/welcome", { headers: { ...CALLER, cookie } }, env)).text();

    expect(readAttribute(findElement(html, "form"), "action")).toBe(SIGNIN_PATH);
    const token = readAttribute(html, "value", 'data-slot="form-csrf"');

    const res = await post(SIGNIN_PATH, env, cookie, token, challenged(formBody(html, { email: USER_EMAIL }), solve(CHALLENGE.signin)));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/verify");
  });
});

describe("the email-change confirmation shares the app's own layout", () => {
  it("renders the app's chrome around the outcome it reports", async () => {
    const { env, db } = await claimEnv(false);
    const token = await emailChangeToken(db.binding);
    const html = await (await confirm(env, token)).text();
    await db.dispose();

    expect(paragraphOf(html)).toBe(`<p class="text-muted-foreground">${MOVED}</p>`);
    expect(readAttributes(html, 'data-slot="navbar"')).toEqual(PRIMARY_NAV);
  });
});

// `/account` is this app's own page rather than forge's, and every case above asserts a redirect
// away from it. These are the ones that render it.
describe("the account page this app owns", () => {
  async function accountPage(state: AuthState = {}) {
    const { env, db } = authEnv({ factors: SETTLED, ...state });
    const { cookie } = await signedIn(env, true);
    const res = await app.request(authPageRouteMap.account.href(), { headers: { ...CALLER, cookie } }, env);
    return { res, html: await res.text(), env, cookie, db };
  }

  it("renders to a settled visitor rather than sending them anywhere", async () => {
    const { res, html } = await accountPage();

    expect(res.status).toBe(200);
    expect(headingOf(html)).toBe('<h1 class="text-xl">Your account</h1>');
  });

  it("names the address the guard established, escaped, so a hostile address cannot reach the markup", async () => {
    const { html } = await accountPage({ email: `a&b'<c>@example.com` });

    expect(refOf(html, "span", "account-email")).toBe('<span data-ref="account-email">a&amp;b&#39;&lt;c&gt;@example.com</span>');
  });

  it("reports the confirmation state the store holds for the address", async () => {
    const { html } = await accountPage({ emailVerifiedAt: 1_700_000_000_000 });

    expect(readInnerMarkup(refOf(html, "span", "account-verified"))).toBe("Address verified");
    expect(readAttribute(refOf(html, "span", "account-verified"), "data-tone")).toBe("success");
  });

  it("dates the account from what the store holds rather than from when the page was rendered", async () => {
    const { html } = await accountPage({ createdAt: Date.UTC(2021, 4, 17) });

    const time = findElement(html, "time");
    expect(readAttribute(time, "datetime")).toBe("2021-05-17T00:00:00.000Z");
    expect(readInnerMarkup(time)).toBe("2021-05-17");
  });

  it("keeps the page out of every cache and out of every search index, which a signed-in page owes", async () => {
    const { res, html } = await accountPage();

    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(findElement(html, "meta", 'name="robots"')).toBe('<meta name="robots" content="noindex">');
  });

  it("mints a sign-out token the sign-out path accepts, rather than borrowing the page's own", async () => {
    const { html, env, cookie } = await accountPage();
    const token = readAttribute(html, "value", 'name="_csrf"');

    const res = await post("/auth/signout", env, cookie, token, new URLSearchParams({ _csrf: token }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(SIGNIN_PATH);
  });

  it("refuses that same token at another path, which is what makes minting it per path load-bearing", async () => {
    const { html, env, cookie } = await accountPage();
    const token = readAttribute(html, "value", 'name="_csrf"');

    const res = await post(ENROL_FINISH_PATH, env, cookie, token, "{}", "application/json");
    expect(res.status).toBe(403);
    expect(res.headers.get("content-type")).toBe("application/problem+json; charset=utf-8");
    expect(await res.text()).toBe('{"type":"about:blank","title":"Forbidden","status":403}');
  });

  it("offers the sign-in methods as a fetch rather than rendering them, so the landing page pays for no factor it was not asked for", async () => {
    const { html, env, cookie } = await accountPage();

    expect(readAttribute(refOf(html, "a", "factors-trigger"), "hx-get")).toBe("/account/factors");
    const panel = await app.request("/account/factors", { headers: { ...CALLER, cookie } }, env);
    expect(panel.status).toBe(200);
    expect(await panel.text()).not.toBe(html);
  });

  it("links the session list, which a settled visitor is admitted to", async () => {
    const { html, env, cookie } = await accountPage();
    const href = readAttribute(refOf(html, "a", "account-sessions"), "href");

    expect(href).toBe("/account/sessions");
    const page = await app.request(href, { headers: { ...CALLER, cookie } }, env);
    expect(page.status).toBe(200);
    expect(headingOf(await page.text())).toBe('<h1 class="text-xl">Your sessions</h1>');
  });

  // The authenticator app is mandatory here, so every visitor the page renders to holds one.
  it("links the authenticator-app replacement, which a settled visitor is admitted to", async () => {
    const { html, env, cookie } = await accountPage();
    const href = readAttribute(refOf(html, "a", "account-totp-replace"), "href");

    expect(href).toBe("/account/totp/replace");
    const page = await app.request(href, { headers: { ...CALLER, cookie } }, env);
    expect(page.status).toBe(200);
    expect(headingOf(await page.text())).toBe('<h1 class="text-xl">Replace your authenticator app</h1>');
  });

  it("links the email-change page rather than putting a second form on the landing page", async () => {
    const { html } = await accountPage();

    expect(readAttribute(refOf(html, "a", "account-email-change"), "href")).toBe("/account/email-change");
  });
});
