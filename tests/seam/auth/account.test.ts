import { describe, expect, it } from "bun:test";

import { findElement, findElements, createFakeAuthD1 } from "@y-core/forge/testing";
import { openBunD1 } from "@y-core/forge/testing/d1/bun";

import type { AppEnv } from "../../../src/app/types";
import { authPageRouteMap } from "../../../src/auth/routes";
import { app } from "../app";
import { createMinimumEnv } from "../bindings";
import { signedInSession } from "./session";

const USER_ID = "01890a5d-ac96-774b-bcce-b302099a8057";
const USER_EMAIL = "ada@example.com";
const CALLER = { "CF-Connecting-IP": "203.0.113.1" };
const SETTLED = ["totp-app", "passkey"] as const;

function envOver(db: unknown): AppEnv {
  return { ...createMinimumEnv(), DB: db, RATE_LIMITER: { limit: async () => ({ success: true }) } } as unknown as AppEnv;
}

/** A settled account on a real SQLite database, so the session fixture's sign-in and step-up record real events. */
async function settledAccount() {
  const db = await openBunD1();
  const hex = USER_ID.replaceAll("-", "");
  const now = Date.now();
  await db.binding.exec(
    `INSERT INTO auth_users (id, email, email_key, email_verified_at, is_admin, created_at, updated_at)
     VALUES (unhex('${hex}'), '${USER_EMAIL}', '${USER_EMAIL}', ${now}, 0, ${now}, ${now})`,
  );
  for (const [index, kind] of SETTLED.entries()) {
    await db.binding.exec(
      `INSERT INTO auth_factors (id, user_id, kind, confirmed_at, created_at, updated_at)
       VALUES (unhex('${index.toString(16).padStart(32, "0")}'), unhex('${hex}'), '${kind}', ${now}, ${now}, ${now})`,
    );
  }
  return { db, env: envOver(db.binding) };
}

function account(env: AppEnv, cookie: string): Promise<Response> {
  return app.request(authPageRouteMap.account.href(), { headers: { ...CALLER, cookie } }, env);
}

describe("the account page's recent activity", () => {
  it("lists the step-up above the sign-in it followed, each with the factor it used", async () => {
    const { db, env } = await settledAccount();
    const { cookie } = await signedInSession(env, USER_ID, true);
    const res = await account(env, cookie);
    const html = await res.text();
    await db.dispose();
    const rows = findElements(html, "li", 'data-ref="security-event"').map((row) => [
      findElement(row, "span", 'data-ref="security-event-type"'),
      findElement(row, "span", 'data-ref="security-event-factor"'),
    ]);

    expect(res.status).toBe(200);
    expect(findElement(html, "h2")).toBe('<h2 class="text-xl">Recent activity</h2>');
    expect(rows).toEqual([
      [
        '<span data-ref="security-event-type" class="text-sm font-medium text-foreground">Verified again</span>',
        '<span data-ref="security-event-factor" class="text-sm text-muted-foreground">Authenticator app</span>',
      ],
      [
        '<span data-ref="security-event-type" class="text-sm font-medium text-foreground">Signed in</span>',
        '<span data-ref="security-event-factor" class="text-sm text-muted-foreground">Emailed code</span>',
      ],
    ]);
  });

  it("answers 503 when the security events cannot be read, rather than an empty list", async () => {
    const db = createFakeAuthD1([{ id: USER_ID, email: USER_EMAIL, factors: SETTLED.map((kind) => ({ kind })) }], {
      failOn: (sql) => (sql.startsWith("SELECT * FROM auth_security_events") ? new Error("D1 is unreachable") : null),
    });
    const env = envOver(db);
    const { cookie } = await signedInSession(env, USER_ID, true);
    const res = await account(env, cookie);

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
  });
});
