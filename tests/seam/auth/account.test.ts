import { describe, expect, it } from "bun:test";

import { createAuthEnv, createVisitor } from "./visitor";

describe("GET /auth/account", () => {
  it("sends an anonymous visitor to the account page on the configured auth host", async () => {
    const { env } = createAuthEnv();
    const res = await createVisitor(env).send("/auth/account");

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://auth.example.test/account");
  });

  it("sends a signed-in visitor to the same page, which the auth host owns", async () => {
    const { env } = createAuthEnv();
    const visitor = createVisitor(env);
    await visitor.signIn();
    const res = await visitor.send("/auth/account");

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://auth.example.test/account");
  });

  it("follows the issuer the request's env names, rather than one fixed when the app was built", async () => {
    const { env } = createAuthEnv(undefined, { AUTH_ISSUER: "https://login.example.org" });
    const res = await createVisitor(env).send("/auth/account");

    expect(res.headers.get("location")).toBe("https://login.example.org/account");
  });
});
