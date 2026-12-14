# Central sign-in playbook: starter and auth-forge

Use this when you need starter signed in at a real auth-forge: two Workers in this container, with starter reaching auth-forge only through its
`AUTH` service binding (Workers RPC to the `AuthBackChannel` entrypoint), and the browser reaching each Worker on its own host. The suite beside
this file runs that setup for you on the tests profile; the rest of this page is the manual run on the dev profile, for a signed-in admin you
can click around in.

## Getting started

```sh
bun run test:integration
```

It serves auth-forge from `AUTH_FORGE_DIR` (default `../auth-forge`) on `https://auth.localhost:8790` and starter on
`https://starter.localhost:8791`, both on the tests profile. It provisions starter's client and three accounts without the UI and runs
`auth.integration.ts` in Chromium. Where `AUTH_FORGE_DIR` holds no checkout, it fails with one line naming the variable.

**If auth-forge's own browser set is running, the two runs collide:** both use ports 8790 and 8791 and auth-forge's `.wrangler/test-state`. Run
one at a time.

## What runs where

| Piece | Where | Reached by |
| --- | --- | --- |
| starter | `/src/starter`, `bun run dev`, port 8787 | the browser, at its own host |
| auth-forge | `/src/auth-forge`, `bun run dev`, port 8788 | the browser for sign-in pages; starter only over `AUTH` |
| `AUTH` binding | wrangler's dev registry, a local directory | starter's server side; it never leaves this container |

- **Both Workers run in this container.** The dev registry is local, so a binding cannot reach a Worker in another workspace.
- **Each Worker needs its own host name, not just its own port.** Both set a cookie named `__Host-session`, and cookies ignore ports.
- **This is the dev profile**: each developer's own secrets and database. The integration suite runs the tests profile, with committed fixtures
  and cleared state; the two never share a database.
- **The browser leg has two variants.** The in-container browser, below, is the one this playbook was verified with. The other is your own
  browser on the host, through Caddy.

## Set up once

1. **Databases.** In each repository, `bun run db:migrate`. To start auth-forge from zero: `bun run db:backup`, `bun run db:reset -- --yes`,
   then `bun run db:migrate`.
2. **Register starter on auth-forge.** From `/src/auth-forge`:

   ```sh
   bunx forge auth client add starter-local --app ../starter --name "Starter (local)" -e dev --yes \
     --redirect-uri https://starter.localhost:8787/auth/callback --post-logout-uri https://starter.localhost:8787/
   ```

   It writes `AUTH_CLIENT_SECRET` into starter's `.forge/secrets/provided.json` and prints the client id for the in-container address. A
   reset database needs the client added again. An existing client's URIs change with `forge auth client update`.
3. **auth-forge's secrets.** Its `provided.json` holds `ADMIN_APPROVAL_CODE`, which `forge cf dev` delivers through `env.dev`, and its
   Turnstile pair, which is Cloudflare's always-pass testing pair locally. `DEV_MAILBOX_TOKEN` is optional; without it, codes are read from the
   log ("Sign up, claim, grant and sign in" step 3). In each repository `bunx forge cf secret status` must end `ready`.

## Address the Workers from the in-container browser

**Each server takes its port and origin as flags**, so neither repository's `.forge/settings.json` needs editing for this run:

```sh
cd /src/auth-forge && bun run dev -- --port 8788 --origin https://auth.localhost:8788
cd /src/starter && bun run dev -- --origin https://starter.localhost:8787
```

starter's committed `env.dev` already names `AUTH_ISSUER=https://auth.localhost:8788`. The one per-developer value is the client id that
"Set up once" step 2 printed, in `/src/starter/.forge/settings.json`:

```json
{ "dev": { "vars": { "AUTH_CLIENT_ID": "<client id>" } } }
```

A browser reaches these `*.localhost` origins as forge's `enableLocalOrigins` sets up (forge's `src/tooling/playwright/README.md`).

## Use a browser on the host (optional, user-run)

starter builds every URI it hands auth-forge on `SITE_ORIGIN`, never on the request URL, so it works behind Caddy:

1. Route Caddy's `auth-forge.devbox.test` to `starter:8788` and `starter.devbox.test` to `starter:8787`.
2. Start each server with the matching origin, and serve on every address so Caddy can reach it:

   ```sh
   cd /src/auth-forge && bun run dev -- --ip 0.0.0.0 --port 8788 --origin https://auth-forge.devbox.test:8443
   cd /src/starter && bun run dev -- --ip 0.0.0.0 --origin https://starter.devbox.test:8443
   ```

3. Register a client for those URIs ("Set up once" step 2, with `https://starter.devbox.test:8443`), and set `AUTH_ISSUER` to
   `https://auth-forge.devbox.test:8443` in `.forge/settings.json`'s `dev.vars`, beside its client id.
4. Stop any auth-forge serving in another workspace first: the browser must sign in at the same auth-forge the binding reaches.

## Bring it up

1. Start auth-forge, then starter, in that order, on the addresses above.
2. starter's startup prints `env.AUTH (auth-forge-dev#AuthBackChannel) … [connected]`. `[not connected]` means auth-forge is not running here.
3. `https://auth.localhost:8788/api/health` and `https://starter.localhost:8787/api/health` answer 200.

## Sign up, claim, grant and sign in

1. **Open `https://starter.localhost:8787/admin/backups`.** It goes to `/auth/signin`, then to auth-forge's `/authorize`, which shows its sign-in.
2. **Sign up.** Follow "Create one" and submit an email. A sign-in form for an address with no verified account sends no code.
3. **Read the code.** With `DEV_MAILBOX_TOKEN` set, `GET https://auth.localhost:8788/__dev/mail?to=<email>` with
   `Authorization: Bearer <token>` lists it. Without it, find the line `Your sign-in code is NNNNNN` in auth-forge's log. Enter it.
4. **Enroll the authenticator app.** It is mandatory. Choose "Set up authenticator app", add the `otpauth://` secret to an authenticator and
   confirm its code, then verify with the **next** step's code: the one just used is refused as a replay.
5. **Generate recovery codes.** auth-forge holds every sign-in at "Recovery codes" until a set exists: choose "Generate recovery codes", type
   one of them back, and "Confirm the new codes". The sign-in then continues to the client.
6. **Claim auth-forge's first administrator.** Open `https://auth.localhost:8788/admin/elevate`. It asks for the administrator code, which is
   `ADMIN_APPROVAL_CODE` from auth-forge's `provided.json`, then offers "Make me an administrator". The claim lands on `/admin/users`.
7. **Grant the user on starter's client.** At `https://auth.localhost:8788/admin/clients/<client id>/members`, enter the email and the role
   `admin` (or `member`), then "Grant access". With no grant, `/authorize` answers 403 "No access".
8. **Sign in to starter.** Open `/admin/backups` again: `/authorize` returns to `/auth/callback`, and the backups page answers 200.

### What to expect once signed in

| Action | Result |
| --- | --- |
| Role changed to `member` on the members page | starter's next request answers 403 "Administrators only", with no re-sign-in |
| Navbar "Sign out" | 303 to auth-forge's `/signout`, which asks to confirm; confirming ends auth-forge's session and returns to starter's `/` |
| A guarded page after sign-out | auth-forge's sign-in form: auth-forge's session is gone, so nothing signs back in silently |
| auth-forge stopped while signed in | starter answers 503 "Sign-in is unavailable" |
| `curl -k "https://127.0.0.1:8787/cdn-cgi/local/scheduled?cron=0+*+*+*+*"` | `ok`: the deletion pull ran over the binding |

## Known gaps

| Gap | Effect here |
| --- | --- |
| The Turnstile widget never issues a token in the `playwright` container | Route `https://challenges.cloudflare.com/turnstile/**` to a stand-in widget that fills `XXXX.DUMMY.TOKEN.XXXX`, which the always-pass testing secret accepts (forge's `serveTurnstileStandIn`, `@y-core/forge/testing/turnstile`) |

## Tear down

Stop both dev servers. To start over: `bun run db:reset -- --yes` in auth-forge, then "Set up once" step 2 again, which replaces
starter's `AUTH_CLIENT_SECRET` and prints the new client id.

## See also

- `TESTING.md` §6a and §6d in the canon (`node_modules/@y-core/forge/warden/canon/`): when a scheduled step runs, and a `*.localhost` host per
  Worker in a multi-Worker browser run.
- forge's `src/tooling/playwright/README.md`: `enableLocalOrigins` and the remote browser's loopback.
