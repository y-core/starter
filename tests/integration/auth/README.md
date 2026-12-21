# Central sign-in playbook: starter and auth-forge

Use this when you need starter signed in at a real auth-forge: two Workers in this container, with starter reaching auth-forge only through its
`AUTH` service binding (Workers RPC to the `AuthBackChannel` entrypoint), and the browser reaching each Worker on its own host. The suite beside
this file runs that setup for you on the tests profile, and a traced run of it shows what crosses the binding. The rest of this page is the
manual run on the dev profile, which `bun run dev` brings up whole, for a signed-in admin you can click around in.

## Getting started

```sh
bun run test:integration
```

It serves auth-forge's tests profile from `AUTH_FORGE_DIR` (default `../auth-forge`) at starter's `env.test` issuer, with the command and
port auth-forge's `docs/INTEGRATION.md` §1 and §4 set, and starter on `https://starter.localhost:8791`, also on the tests profile. It
provisions starter's client and four accounts without the UI and runs `auth.integration.ts` in Chromium. Where `AUTH_FORGE_DIR` holds no
checkout, it fails with one line naming the variable.

**If auth-forge's own browser set is running, the two runs collide** (`docs/INTEGRATION.md` §4), and they also share auth-forge's
`.wrangler/test-state`. Run one at a time.

## Check that starter reaches auth-forge only over the binding

A traced run lets you confirm that starter's server-side calls to auth-forge go over the `AUTH` binding, and that the browser alone uses HTTP.

**A trace holds session cookies and the tests profile's fixture secrets:** keep it in the gitignored `test-results/`, and never share or commit
one.

1. Run the suite with tracing on:

   ```sh
   bun run test:integration -- --trace on
   ```

   Expected result: every case passes, and each case writes a `trace.zip` in its own folder under `test-results/`.
2. Open the trace of case 2, the administrator's round trip, with `bunx playwright show-trace <trace.zip>` on a machine with a display, or drop
   it on [Playwright's trace viewer](https://trace.playwright.dev), which reads it in your browser. Open its Network tab.
   Expected result: between auth-forge's `302` to `/auth/callback` and starter's `303` from it, the browser makes no request. starter redeemed
   the code server-side.
3. Open case 4's trace.
   Expected result: after the role changes through `forge auth client grant`, the reload of `/admin/backups` answers `403` with no request to
   auth-forge. starter read the role over the binding.
4. Read the `[auth-forge]` request lines in the run's output. starter's lines carry `[starter]`.
   Expected result: only the pages and assets the browser loads, such as `/authorize`, `/auth/signin`, `/auth/signup`, `/auth/verify`,
   `/account/*`, `/admin/users*` and `/assets/*`. `/signout` never appears: starter ends both sessions over the binding, and no case here
   makes that revoke fail or end nothing. `tests/seam/auth/router.test.ts` covers the fallback.
   No route answers a back-channel call: those are methods of the `AuthBackChannel` entrypoint, which only a binding reaches.
5. Find case 17's log line, logged after auth-forge stops.
   Expected result: `{"operation":"resolve","reason":"unreachable",…,"message":"auth relying back channel failure"}`. starter logs a failed
   binding call; a successful one is not logged.

A local run does not prove the transport or the deployment. Here the binding crosses two `wrangler` processes through the dev registry; on
Cloudflare it connects two deployed Workers. Production config and secrets, custom domains and cookies on real domains need a deploy of both
Workers.

## What runs where

| Piece | Where | Reached by |
| --- | --- | --- |
| starter | `/src/starter`, port 8787 | the browser, at its own host |
| auth-forge | `AUTH_FORGE_DIR` (default `../auth-forge`), port 8786 | the browser for sign-in pages, leaving starter's page and returning; starter only over `AUTH` |
| `AUTH` binding | wrangler's dev registry, a local directory | starter's server side; it never leaves this container |

- **`bun run dev` in starter starts both,** in the order auth-forge's `docs/INTEGRATION.md` §4 sets. `scripts/dev.ts` starts auth-forge's
  `bun run dev` on port 8786 at starter's `AUTH_ISSUER`, waits for its `/api/health`, then starts starter. auth-forge's output also goes to
  `.wrangler/auth-forge.log`, truncated each run. Ctrl-C stops both. Where `AUTH_FORGE_DIR` holds no checkout, it exits with one line naming
  the variable.
- **Both Workers run in this container.** The dev registry is local, so a binding cannot reach a Worker in another workspace.
- **Each Worker needs its own host name, not just its own port.** Both set a cookie named `__Host-session`, and cookies ignore ports.
- **This is the dev profile**: each developer's own secrets and database. The integration suite runs the tests profile, with committed fixtures
  and cleared state; the two never share a database.

## Set up once

1. **Databases.** In each repository, `bun run db:migrate`. To start auth-forge from zero: `bun run db:backup`, `bun run db:reset -- --yes`,
   then `bun run db:migrate`.
2. **Register starter on auth-forge**, open to any account, which is granted `member` on its first sign-in, so "Sign up" lands signed in.
   From `/src/auth-forge`:

   ```sh
   bunx forge auth client add starter-dev --app ../starter --name "Starter (dev)" -e dev \
     --redirect-uri https://starter.devbox.test:8443/auth/callback --post-logout-uri https://starter.devbox.test:8443/ \
     --redirect-uri https://starter.localhost:8787/auth/callback --post-logout-uri https://starter.localhost:8787/ \
     --policy open --default-role member
   ```

   It writes `AUTH_CLIENT_SECRET` into starter's `.forge/secrets/provided.json`, replacing any earlier client's, and prints the client id. A
   reset database needs the client added again. An existing client's URIs or policy change with `forge auth client update`.
3. **Point starter at it.** In `/src/starter/.forge/settings.json`, beside the address Caddy serves starter on:

   ```json
   {
     "dev": {
       "vars": { "AUTH_ISSUER": "https://starter-8786.devbox.test:8443", "AUTH_CLIENT_ID": "<client id>" },
       "ip": "0.0.0.0",
       "origin": "https://starter.devbox.test:8443"
     }
   }
   ```

   Without `dev.vars.AUTH_ISSUER`, the committed `env.dev` value `https://auth.localhost:8786` applies, for the in-container browser
   (forge's `enableLocalOrigins`, its `src/tooling/playwright/README.md`).
4. **Route Caddy** (host-side, user-run): add `"ports": [8787, 8786]`, 8787 first, to `~/.devctl/projects/starter.json` beside any
   keys already there, then run `devctl down starter` and, from starter's checkout on the host, `devctl sh --route`. Caddy serves the first
   port as `starter.devbox.test` and 8786 as `starter-8786.devbox.test`, both on 8443.
5. **auth-forge's secrets.** Its `provided.json` holds `ADMIN_APPROVAL_CODE`, which `forge cf dev` delivers through `env.dev`, and its
   Turnstile pair, which is Cloudflare's always-pass testing pair locally. `DEV_MAILBOX_TOKEN` is optional; without it, codes are read from the
   log ("Sign up, claim, grant and sign in" step 2). In each repository `bunx forge cf secret status` must end `ready`.

## Bring it up

1. `bun run dev` in `/src/starter`. Stop any auth-forge serving in another workspace first: the browser must sign in at the same auth-forge the
   binding reaches.
2. starter's startup prints `env.AUTH (<service>#AuthBackChannel) … [connected]`, the `env.dev` service auth-forge's `docs/INTEGRATION.md` §1
   names. `[not connected]` means auth-forge is not running here.
3. `https://starter-8786.devbox.test:8443/api/health` and `https://starter.devbox.test:8443/api/health` answer 200.

## Sign up, claim, grant and sign in

1. **Open `https://starter.devbox.test:8443/` and choose Account, then "Sign up".** The page leaves for auth-forge's sign-up, "Create your
   <client name> account". Submit an email with "Create account".
2. **Read the code.** With `DEV_MAILBOX_TOKEN` set, `GET https://starter-8786.devbox.test:8443/__dev/mail?to=<email>` with
   `Authorization: Bearer <token>` lists it. Without it, run `tail -f .wrangler/auth-forge.log` in `/src/starter`
   and find the `mail.deliver` line, whose `text` holds `Your sign-in code is NNNNNN`. On "Check your email", enter it and choose "Verify code".
3. **Enroll the authenticator app.** It is mandatory. Choose "Set up authenticator app", scan the QR code (or, under "Can't scan it? Enter this
   key", use "Copy key") and enter the app's code in "Enter the 6-digit code from the app", then "Confirm the code". Verify with the **next**
   step's code and "Verify code": the one just used is refused as a replay.
4. **Generate recovery codes.** Choose "Generate recovery codes" and save the set that "Save your recovery codes" shows, then select "I have saved
   my recovery codes" and "Continue". The browser returns to starter's page signed in, at the address it had.
5. **Claim auth-forge's first administrator.** Open `https://starter-8786.devbox.test:8443/admin/elevate`. It asks for the administrator code,
   which is `ADMIN_APPROVAL_CODE` from auth-forge's `provided.json`, then offers "Make me an administrator". The claim lands on `/admin/users`.
6. **Make the account starter's admin.** At `https://starter-8786.devbox.test:8443/admin/clients/<client id>/members`, set its role to `admin`.
7. **Open Account, then Backups.** The backups list answers 200. If your last step-up is older than 15 minutes, a change to an admin page
   answers "Confirm it's you", whose link steps up at auth-forge and returns. Reading the list is not a change, and this app has no admin
   change yet, so integration case 10 drives one by hand.

### What to expect once signed in

| Action | Result |
| --- | --- |
| Account, then Account | see [the Account round trip](#check-each-sign-in-journey-by-hand), step 1 |
| Role changed to `member` on the members page | starter's next request answers 403 "Administrators only", with no re-sign-in |
| Account, then "Sign out" | starter's page reloads signed out, at the address it had; starter ended auth-forge's session too, over the binding |
| "Sign in" after sign-out | auth-forge's sign-in asks for the email and code again: nothing signs back in silently |
| auth-forge stopped while signed in | starter answers 503 "Sign-in is unavailable" |
| Grant revoked, or starter's client disabled, on auth-forge | as auth-forge's `docs/INTEGRATION.md` §6 sets out |
| `curl -k "https://127.0.0.1:8787/cdn-cgi/local/scheduled?cron=0+*+*+*+*"` | `ok`: the deletion pull ran over the binding |

## Check each sign-in journey by hand

Each step below is the manual run of one integration case, on the dev profile with an account from "Sign up, claim, grant and sign in". Sign
out first wherever a step starts signed out. `<client name>` is the name you registered starter's client under, `Starter (dev)` above.

1. **Account round trip (case 11).** Signed in, open Account, then Account.
   Expected result: a new tab opens auth-forge's `/account` with the heading "Your account" and, in auth-forge's top bar, a link
   "‹ Back to <client name>" to starter's origin. Following it lands on starter's home page, still signed in; the first tab stays where it
   was.
2. **An expired sign-in (case 12).** Signed out, open `/admin/backups`, which sends you to auth-forge's sign-in. There, delete starter's
   `__Host-auth-signin` cookie in the browser's developer tools (Application, then Cookies, then starter's origin), and finish the sign-in.
   Expected result: starter's `/auth/callback` answers 400 with the heading "Sign-in didn't finish", in starter's own header and footer with
   one main landmark. With no pending sign-in to match, its full-width "Sign in again" button links plain `/auth/signin` and returns to the
   home page signed in, without asking for a code: auth-forge's session is still live. Then, signed out, open `/admin/backups` again and,
   before the callback loads, change its `code` in the address bar. Expected result: the same page, whose "Sign in again" now links
   `/auth/signin?next=%2Fadmin%2Fbackups` and returns to the backups page signed in.
3. **A tampered callback (case 5).** Start a sign-in, and before the callback loads, change its `state` or its `iss` in the address bar.
   Expected result: 400 with the heading "Sign-in didn't finish".
4. **A recovery-code sign-in (case 13).** Signed out, open Account, then "Sign in". Submit the email with "Send a code", then its code,
   then choose "Use a recovery code instead", enter one of the account's recovery codes and choose "Verify code".
   Expected result: auth-forge's `/account/factors` page, "Sign-in methods", says "You signed in with a recovery code" and counts the unused
   codes left. Its "Continue to <client name>" button returns to starter's home page signed in.
5. **The theme crosses to auth-forge (case 14).** Set the operating system, or the browser's emulated `prefers-color-scheme`, to light. Signed
   out on starter's home page, press the theme toggle until the page is dark, then open Account, then "Sign in".
   Expected result: auth-forge's sign-in page is dark from its first frame, with no light flash: its `<html>` carries
   `data-theme-preference="dark"` and `class="dark"`, and its computed `color-scheme` is `dark`.
6. **Two tabs sign in at once (case 15).** Signed out, open Account, then "Sign in" on starter's home page, and leave auth-forge's sign-in
   page open. In a second tab, open `/admin/backups`, which also sends you to auth-forge's sign-in. Finish the sign-in in the first tab, then
   enter your email in the second tab's form, without reloading it, and submit it. auth-forge recovers the stale form and forwards the
   now signed-in visitor (proven in its `tests/seam/auth.test.ts`, "a sign-in or sign-up form left open in a second tab").
   Expected result: the first tab returns to starter's home page signed in, and the second to the backups page signed in. starter's
   `__Host-auth-signin` cookie holds up to three pending sign-ins, so the second does not replace the first.
7. **Up and back on auth-forge's account pages (case 16).** Signed in, open Account, then Account, and on auth-forge's account home choose
   "Sessions".
   Expected result: the sessions page's top bar holds an up link to `/account` and no link back to starter. Following it returns to the
   account home, whose top bar still links "‹ Back to <client name>": auth-forge remembers the app from the first visit. Following that lands
   on starter's home page, signed in.

## Tear down

Stop `bun run dev`, which stops both servers. To start over: `bun run db:reset -- --yes` in auth-forge, then "Set up once" steps 2 and 3
again: the new client replaces starter's `AUTH_CLIENT_SECRET`, and its id goes in `dev.vars`.

## See also

- auth-forge's `docs/INTEGRATION.md`: §1, the `AUTH` service and `AUTH_ISSUER` for each environment; §4, running both Workers side by side;
  §6, what a disabled client or a revoked grant answers.
- `TESTING.md` §6a and §6d in the canon (`node_modules/@y-core/forge/warden/canon/`): when a scheduled step runs, and a `*.localhost` host per
  Worker in a multi-Worker browser run.
- forge's `src/tooling/playwright/README.md`: `enableLocalOrigins` and the remote browser's loopback.
