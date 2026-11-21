import { createAuthSessionStore } from "@y-core/forge/auth";
import { AUTH_PENDING_SIGNIN_SESSION_KEY, establishAuthSession, markAuthStepUp } from "@y-core/forge/auth/web";
import { getAppContext } from "@y-core/forge/context";
import { createController, get, route } from "@y-core/forge/router";
import { sessionCtx } from "@y-core/forge/session";
import { createD1Client } from "@y-core/forge/storage/db";

import { securityHeaders } from "../../../src/app/config";
import type { AppEnv } from "../../../src/app/types";
import { createWorker } from "../../../src/worker";
import { quietChannels } from "../app";

const fixtureRouteMap = route({ session: get("/fixture/session") });

// Built through the app's own session guard rather than serialized here, so the cookie is the one a
// browser would hold, and a signed-in one names a real `auth_sessions` row in `env.DB`.
const fixtureApp = createWorker(securityHeaders, quietChannels);
fixtureApp.map(
  fixtureRouteMap,
  createController(fixtureRouteMap, {
    actions: {
      session: async (context) => {
        const c = getAppContext<AppEnv>(context);
        const session = sessionCtx.get(c);
        const query = c.url.searchParams;
        const pending = query.get("pending");
        if (pending !== null) session.set(AUTH_PENDING_SIGNIN_SESSION_KEY, pending);
        const userId = query.get("userId");
        if (userId !== null) {
          const sessions = createAuthSessionStore(createD1Client(c.env.DB));
          const now = Date.now();
          const established = await establishAuthSession(session, sessions, userId, Number(query.get("signedInAt")), now, { kind: "email-otp" });
          if (!established.ok) throw established.error;
          if (query.has("steppedUp")) {
            const stepped = await markAuthStepUp(session, sessions, now, now, "totp-app");
            if (!stepped.ok) throw stepped.error;
          }
        }
        return new Response(session.id);
      },
    },
  }),
);

/** A session cookie as `env`'s worker issues it, and the session id a CSRF token is minted under. */
export interface SessionFixture {
  readonly cookie: string;
  readonly id: string;
}

async function issue(env: AppEnv, query: Record<string, string>): Promise<SessionFixture> {
  const res = await fixtureApp.request(`${fixtureRouteMap.session.href()}?${new URLSearchParams(query)}`, {}, env);
  if (res.status !== 200) throw new Error(`session fixture: answered ${res.status}`);
  const cookie = res.headers
    .getSetCookie()
    .find((line) => line.startsWith("__Host-session="))
    ?.split(";")[0];
  if (cookie === undefined) throw new Error("session fixture: no session cookie was issued");
  return { cookie, id: await res.text() };
}

/** A session that exists but names nobody — what an anonymous visitor mid-sign-in carries. */
export function anonymousSession(env: AppEnv, email: string): Promise<SessionFixture> {
  return issue(env, { pending: email });
}

/** `userId` signed in at `signedInAt` with an emailed code, and stepped up now with the authenticator app where `steppedUp`. */
export function signedInSession(env: AppEnv, userId: string, steppedUp = false, signedInAt = Date.now()): Promise<SessionFixture> {
  return issue(env, { userId, signedInAt: String(signedInAt), ...(steppedUp ? { steppedUp: "" } : {}) });
}
