/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { readAttribute, findElement, readInnerMarkup, render } from "@y-core/forge/testing";

import { AccountView } from "../../../src/auth/views/account";

// Here rather than in the seam suite because `createFakeAuthD1` answers a verified address and a creation
// date for every user it holds, so nothing driven through the app reaches these branches.
const PROPS = {
  email: "ada@example.com",
  emailVerifiedAt: 1_700_000_000_000,
  createdAt: Date.UTC(2021, 4, 17),
  factorsPath: "/account/factors",
  emailChangePath: "/account/email-change",
  sessionsPath: "/account/sessions",
  totpReplacePath: "/account/totp/replace",
  signoutPath: "/auth/signout",
  signoutToken: "token",
  events: [],
};

describe("AccountView", () => {
  it("warns a visitor whose address is unconfirmed, rather than defaulting to reassurance", async () => {
    const badge = findElement(await render(<AccountView {...PROPS} emailVerifiedAt={null} />), "span", 'data-ref="account-verified"');

    expect(readInnerMarkup(badge)).toBe("Address unverified");
    expect(readAttribute(badge, "data-tone")).toBe("warning");
  });

  it("confirms an address the store stamped, on the tone that reads as settled", async () => {
    const badge = findElement(await render(<AccountView {...PROPS} />), "span", 'data-ref="account-verified"');

    expect(readInnerMarkup(badge)).toBe("Address verified");
    expect(readAttribute(badge, "data-tone")).toBe("success");
  });

  it("says nothing about when the account was created where the store holds no date", async () => {
    expect(findElement(await render(<AccountView {...PROPS} createdAt={null} />), "p", 'data-ref="account-created"')).toBe("");
  });

  it("offers no authenticator-app replacement where the page was given no path for one", async () => {
    expect(findElement(await render(<AccountView {...PROPS} totpReplacePath={null} />), "a", 'data-ref="account-totp-replace"')).toBe("");
  });

  it("renders that line when the store does hold one, so the case above is an absence and not a broken selector", async () => {
    expect(findElement(await render(<AccountView {...PROPS} />), "p", 'data-ref="account-created"')).toBe(
      '<p data-ref="account-created" class="max-w-prose text-sm text-pretty text-muted-foreground">This account was created <time datetime="2021-05-17T00:00:00.000Z" class="tabular-nums">2021-05-17</time>.</p>',
    );
  });
});
