import { CSRF_FIELD_DEFAULT } from "@y-core/forge/form";
import { findTag, readAttribute } from "@y-core/forge/testing";

import type { AppEnv } from "../../../src/app/types";
import { createAdmittingLimiter } from "../../limiter";
import { app } from "../app";
import { SITE_ORIGIN, createMinimumEnv } from "../bindings";
import { ISSUER, createAuthHost } from "./host";

/** The address every visitor's requests carry as `CF-Connecting-IP`. */
export const VISITOR_IP = "203.0.113.7";

/** A fake auth host and the minimum env wired to it, with limiters that admit every call so the relying routes' and console's limits pass. */
export function createAuthEnv(issuer = createAuthHost(), overrides: Record<string, unknown> = {}) {
  const env = {
    ...createMinimumEnv(),
    AUTH: issuer.binding,
    RATE_LIMITER: createAdmittingLimiter(),
    AUTH_RATE_LIMITER: createAdmittingLimiter(),
    ...overrides,
  } as unknown as AppEnv;
  return { env, issuer };
}

/** One browser on the app's origin over the production app, keeping every cookie the app sets and dropping one it expires. */
export function createVisitor(env: AppEnv) {
  const jar = new Map<string, string>();
  async function send(path: string, init: RequestInit = {}): Promise<Response> {
    const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
    const headers = {
      "CF-Connecting-IP": VISITOR_IP,
      ...(init.headers as Record<string, string> | undefined),
      ...(cookie === "" ? {} : { cookie }),
    };
    const res = await app.request(`${SITE_ORIGIN}${path}`, { redirect: "manual", ...init, headers }, env);
    for (const set of res.headers.getSetCookie()) {
      const [pair = ""] = set.split(";");
      const name = pair.slice(0, pair.indexOf("="));
      const value = pair.slice(pair.indexOf("=") + 1);
      if (value === "" || /max-age=0\b/i.test(set)) jar.delete(name);
      else jar.set(name, value);
    }
    return res;
  }
  async function signIn(startPath = "/auth/signin", callback: Record<string, string> = {}): Promise<Response> {
    const authorize = new URL((await send(startPath)).headers.get("location") ?? "");
    const query = new URLSearchParams({ code: "c0de", state: authorize.searchParams.get("state") ?? "", iss: ISSUER, ...callback });
    return send(`/auth/callback?${query.toString()}`);
  }
  async function signOutToken(): Promise<string> {
    const html = await (await send("/")).text();
    return readAttribute(findTag(html, `name="${CSRF_FIELD_DEFAULT}"`), "value");
  }
  function signOut(fields: Record<string, string>): Promise<Response> {
    return send("/auth/signout", {
      method: "POST",
      headers: { Origin: SITE_ORIGIN, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
    });
  }
  return { jar, send, signIn, signOutToken, signOut };
}
