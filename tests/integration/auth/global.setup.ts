import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { request } from "@playwright/test";

import { absentReason, authForgeDir, authForgePresent } from "../../../config/auth-forge";
import { fixtures } from "../../../src/app/secrets.fixtures";
import { runForge } from "./helpers";
import { authOrigin, clientId, CLIENT_NAME, CLIENT_SLUG, spentSteps, STARTER_ORIGIN } from "./hosts";
import { SEEDED_TOTP_SECRET, SEEDED_USERS } from "./seeded";

const starterDir = fileURLToPath(new URL("../../../", import.meta.url));

async function waitForOk(url: string): Promise<void> {
  const context = await request.newContext({ ignoreHTTPSErrors: true });
  try {
    let last = "no answer";
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const res = await context.get(url, { failOnStatusCode: false, maxRedirects: 0 }).catch((error: unknown) => String(error));
      if (typeof res !== "string" && res.status() === 200) return;
      last = typeof res === "string" ? res : String(res.status());
      await new Promise((settle) => setTimeout(settle, 500));
    }
    throw new Error(`integration setup: ${url} never answered 200 (last: ${last})`);
  } finally {
    await context.dispose();
  }
}

/** Waits for both Workers, then migrates the state each server cleared at start and provisions starter's client and accounts on auth-forge. */
export default async function globalSetup(): Promise<void> {
  if (!authForgePresent) throw new Error(`test:integration: ${absentReason}`);
  rmSync(spentSteps, { force: true });
  await waitForOk(`${authOrigin}/api/health`);
  // starter's `/api/health` reports a backup in `BACKUPS`, which a cleared state never holds.
  await waitForOk(`${STARTER_ORIGIN}/`);
  runForge(authForgeDir, ["db", "migrate", "--tests", "--yes"]);
  runForge(starterDir, ["db", "migrate", "--tests", "--yes"]);
  runForge(
    authForgeDir,
    [
      ...["auth", "client", "add", CLIENT_SLUG, "--tests", "--id", clientId, "--name", CLIENT_NAME],
      ...["--redirect-uri", `${STARTER_ORIGIN}/auth/callback`, "--post-logout-uri", `${STARTER_ORIGIN}/`],
    ],
    fixtures.AUTH_CLIENT_SECRET,
  );
  for (const { email, admin, role } of Object.values(SEEDED_USERS)) {
    runForge(authForgeDir, ["auth", "user", "add", email, "--tests", "--totp", ...(admin ? ["--admin"] : [])], SEEDED_TOTP_SECRET);
    runForge(authForgeDir, ["auth", "client", "grant", CLIENT_SLUG, email, "--role", role, "--tests"]);
  }
}
