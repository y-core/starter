# forge-starter

A Cloudflare Workers application on [`@y-core/forge`](https://github.com/y-core/forge) — the
fleet's starter, and its proof that the shared library is sufficient for a Worker app on its own.
fetch-router over Tailwind v4 and HTMX, rendered SSR; static assets in `public/` are served by
Wrangler.

This file is the day-one guide for a human. Agent-facing detail lives in
[`CLAUDE.md`](CLAUDE.md) and in the fleet canon, which ships in the installed
`@y-core/forge` alongside that library's own documents. This repository adds no governing prose of
its own: every ruling is in the canon, or in a comment at the code it governs.

---

<!-- feature:auth:begin -->

**Clone auth-forge beside starter first:** `bun run dev` starts it too, as [Signing in](#signing-in) explains.

<!-- feature:auth:end -->

## Getting started, behind devctl

```sh
devctl up starter
```

Then browse **[the devbox site](https://starter.devbox.test:8443)**. The same URL works from inside the container, so
a link you paste from a terminal is the link you open in a browser.

Registration is auto-detected from the `dev` block in `wrangler.jsonc` — already
`local_protocol: "https"` on port 8787 — so there is nothing to register by hand. `forge cf dev`
binds `127.0.0.1` and names that origin as `SITE_ORIGIN`, so the proxy needs two local overrides in
`.forge/settings.json`, which is gitignored: listen everywhere, and name the devbox origin as the
public one, which `forge cf dev` then passes as `SITE_ORIGIN`:

```json
{ "dev": { "ip": "0.0.0.0", "origin": "https://starter.devbox.test:8443" } }
```

Set the local secrets first, as Secrets below says.

`devctl` is a host command; it cannot be run from inside the workspace.

## Getting started, without the proxy

```sh
bun install
bunx forge cf secret status   # what is left to set up locally, as Secrets below says
bun run dev
```

Browse **[the local site](https://127.0.0.1:8787)** and accept the self-signed certificate.
`forge cf dev` sets `SITE_ORIGIN` to the origin it serves, so there is nothing to override.

## Start your own app

While `config/features.config.ts` exists, this tree is the demonstrator: the starter plus the optional
features that manifest lists. To start a project from it, clone it, install, and curate a copy
holding only the features you want:

```sh
git clone https://github.com/y-core/starter.git starter && cd starter
bun install
bunx forge curate --list                    # the features, and what each requires
bunx forge curate ../my-app --keep contact  # contact and what it requires; every other feature dropped
cd ../my-app && bun i && bun run build:assets && bun run verify
```

`--drop` is the other way to choose: `bunx forge curate ../my-app --drop showcase` drops showcase and
everything that requires it, and keeps every other feature.

`--keep` and `--drop` each take a comma-separated list, and cannot be combined; `--keep ""` keeps no
feature at all. The target must be a new or empty directory. The copy holds what git sees — tracked
and untracked files, minus anything `.gitignore` excludes — so it arrives without `node_modules`,
and a copy that keeps no feature arrives without `config/features.config.ts` too.

## Verifying

```sh
bun run verify            # the gate — every step must pass
bun run verify:static     # the dev loop — every static row, nothing started
bun run verify:scheduled  # the release gate — adds the workerd and browser sets to the plain gate
bun run verify --list     # print the steps of the selected tier, run none
bun run fix               # auto-fix what the gate can fix, then re-run it
bun run test              # the unit and seam suites, which need nothing started
bun run test:browser      # the browser set — real Chromium over loopback https
```

`config/steps.config.ts` is the single source of truth for the gate's steps and the tier each runs from.
Read the membership off `--list`. `verify:scheduled` runs Firefox and WebKit as well, on devctl's
`playwright-compat` server, and fails without it.

`bun run test:browser` needs nothing started first: `playwright.config.ts` starts `forge cf dev --tests`,
read from forge's `readTestServer()` — **8788, bound to `127.0.0.1`**, on the committed secret fixtures
and a state directory cleared at start — and never reuses one already listening. To watch the same
pages by hand, run `bun run build:assets && bunx forge cf dev --tests` with `test:browser` stopped,
since the two want the one port.

## Layout

| Path | Contents |
| --- | --- |
| `src/` | routes, controllers, middleware, SSR views, CSP — never ships to the browser |
| `src/model/` | typed page and site content shapes |
| `src/<feature>/` | one optional feature, with the same layer directories inside it |
| `src/client/` | HTMX wiring and mounted scopes — the only code that runs in the browser |
| `tests/unit/` | a module in isolation |
| `tests/seam/` | driven through the composition root |
| `tests/workerd/` | under wrangler's test harness, run by Playwright's `workerd` project |
| `tests/browser/` | under a real browser |
| `config/` | build-time config: the gate's step table, the asset pipeline, the database |

`src/worker.ts` is the composition root and the one Worker entry. What development adds — the
Wrangler live-reload script hash, the log viewer — comes through the `#app/relax` package
alias, whose dev target only `forge cf dev` resolves, so none of it can reach production by
construction.

## Secrets

`src/app/secrets.ts` declares every secret the Worker reads. Local values live in `.forge/secrets/`,
which is gitignored; tests read the committed `src/app/secrets.fixtures.ts` instead. Ask forge what
is left to set up, which never prints a value:

```sh
bunx forge cf secret status
```

The key root, `APP_KEY`, is two slots, and `bun run dev` generates both on its first run. Set every other value from where its status
row's source says, typed at the prompt or piped, never as an argument:

```sh
bunx forge cf secret set HEALTH_SECRET   # openssl rand -hex 32 | bunx forge cf secret set HEALTH_SECRET
```

A deployed Worker holds its own values: set each one on the host with `--env X`, or `--remote` for the
top-level Worker, never in an agent workspace. The deploy pipeline's `forge cf sync --commit` generates
the root slots there.

<!-- feature:auth:begin -->
`AUTH_CLIENT_SECRET` is this app's client secret on the auth host, which never displays it:
`forge auth client add`, run from the auth host's checkout with `--app` pointing here, writes it into
this app's local secrets and prints the client id to set as `AUTH_CLIENT_ID`. With `--target remote`,
`add` and `rotate` set it on this app's deployed top-level Worker instead. Name neither `--env` nor
`--app-env`: this app deploys no named environment. The rest is forge's `src/tooling/auth/README.md`.
<!-- feature:auth:end -->

<!-- feature:turnstile:begin -->
The Turnstile secret fixture is Cloudflare's always-pass testing secret, and the site key fixture a
placeholder. The testing secret passes only in a `forge cf dev` build, which skips the hostname and
action comparisons it cannot satisfy. `forge cf secret set` accepts it as a local value even though it
is also the fixture, and refuses it for a deployed Worker; pair it with Cloudflare's always-pass testing
site key, `1x00000000000000000000AA`, or set the keys of a widget of your own.
<!-- feature:turnstile:end -->

<!-- feature:auth:begin -->

## Signing in

This app holds no accounts: it signs its visitors in at the auth host named by `AUTH_ISSUER`, over the
`AUTH` service binding to that host's `AuthBackChannel` entrypoint, forge's central mode
(`AUTH_CENTRAL.md` §1). Under `bun run dev` the binding reaches `auth-forge-dev`, the auth host's dev
Worker, which must run on the same machine: Wrangler's dev registry is a local directory, so `bun run dev`
starts it first, as [the integration playbook's What runs where](tests/integration/auth/README.md#what-runs-where)
describes. Accounts, passkeys and the first administrator are claimed on the auth host; "Sign in" and
"Sign up" leave this page for the auth host's and come back to it when done. `/admin/backups` here admits a user whose grant
on this client carries the `admin` role, which the auth host's client members page assigns. Signing out here is
global and in place: it ends this app's session and, over the binding, the auth host's.
<!-- feature:auth:end -->

## Deploying

**The zone allow-list applies once the Worker has a route on a zone**: `routes` in `wrangler.jsonc`, with `exposure: { require: "unroutable" }`
relaxed in `config/steps.config.ts` in the same commit, and `SITE_ORIGIN` in `src/app/config.ts` set to that origin. Until then nothing runs it
and nothing fails without it. `config/site.config.ts` derives the allowed paths from every route map. **This template defines no `cf:*`
script**, because every resource id in `wrangler.jsonc` is a local placeholder (forge's `CONFIG_BASELINE.md` §4); a fork adds them in the
commit that gives it real ids. The credentials go in the shell, never in a file:

```sh
export CLOUDFLARE_ZONE_ID=… CLOUDFLARE_API_TOKEN=…
bunx forge cf sync zone            # compare the zone's rules with config/site.config.ts, change nothing
bunx forge cf sync zone --commit   # write them
```

**Sync the zone, then push, then deploy.** Allowing a route early is harmless; deploying a route the zone does not allow challenges every real
visitor. `--commit` owns only the two rules forge marks, and writes every other rule back unchanged and in place: run it without `--commit`
first, and confirm that every rule added in the dashboard reads `kept` and that none warns it looks like forge's old one. The token needs
`Zone → Zone WAF: Edit` and `Zone → Zone: Read`; if both phases fail with code 10000, the missing one is `Account → Account Rulesets: Edit`. The
rest is forge's `src/tooling/cf/README.md`, section "Reconciling zone rules".

<!-- feature:db:begin -->

**Create the database before the first deploy.** `forge cf sync` holds the account to `wrangler.jsonc`. It reads `CLOUDFLARE_API_TOKEN` from the
shell, and the account from `account_id` in `wrangler.jsonc`, then `CLOUDFLARE_ACCOUNT_ID`, then the one account the token reaches. The token
must be user-scoped and hold Workers CI, since `package.json` pins `bun@`:

```sh
export CLOUDFLARE_API_TOKEN=…
bunx forge cf sync            # report what differs, change nothing
bunx forge cf sync --commit   # create and write the ids
```

The commit also creates `forge-starter-backups`, the `BACKUPS` bucket `bun run db:backup` writes its dumps to.

A database that needs a jurisdiction or a location hint is created first, under the `database_name` in `wrangler.jsonc`, and the commit then
adopts it by name:

```sh
wrangler d1 create forge-starter --jurisdiction eu
```

A preview database is created with `wrangler d1 create` and its id set as `preview_database_id` by hand; read replication is turned on in the
Cloudflare dashboard. The rest is forge's `src/tooling/cf/README.md`, section "Setting up a D1 database".

**A deploy never applies a migration; it refuses to ship code ahead of one.** Put the migration check in front of `bunx forge cf deploy` in the
deploy command below:

```sh
bunx forge db migrate status --check --target remote && bunx forge cf deploy
```

The check exits non-zero while any migration is pending on the
deployed database, so the previous Worker keeps serving. Apply each migration by hand before pushing the code that needs it:

```sh
bunx forge db schema check && bunx forge db migrate --target remote
```

Keeping the apply a human step means a preview branch or two overlapping builds can never write the deployed schema. The build's token needs
`Account → D1 → Read`, and the one the apply reads from your shell `Account → D1 → Edit` (forge's `DATABASE_MANAGEMENT.md` §9a).
<!-- feature:db:end -->

**Deploy only through Workers Builds**; `forge cf deploy` refuses to upload anywhere else. Set `CLOUDFLARE_API_TOKEN` as a build secret, the
build command to the install and the asset build ending in the gate, so a failing gate stops the build before the deploy command runs:

```sh
bun install --frozen-lockfile && bun run build:assets && bunx forge verify
```

Set the non-production branch deploy command to `bunx forge cf preview`, and the deploy command to:

```sh
bunx forge cf secret status --remote --check && bunx forge cf sync --commit && bunx forge cf deploy
```

The first step fails while the Worker lacks a value you provide, and the second generates each missing key slot and never overwrites one, so
the token needs `Account → Workers Scripts → Edit`. `public/` is generated and gitignored, so never force a deploy past a failed asset build.

## Gotchas

**`allowedOrigins` is derived from `SITE_ORIGIN` alone**, so an origin the browser uses but
`SITE_ORIGIN` does not name makes every form POST fail the origin check with a 403. Swapping
`SITE_ORIGIN` is the posture rather than a workaround (`WORKERS_PLATFORM.md` §4e): under
`forge cf dev`, a profile's `origin` in `.forge/settings.json` swaps it, as the devbox does, and
`FORGE_DEV_ORIGINS` under `dev.vars` admits a second origin at once.

**`SITE_ORIGIN` is declared nowhere** — `forge cf dev` sets it to the origin it serves, or to the profile's
`origin`, the browser suite's included, and production falls through to the literal in `src/app/config.ts`.

**Nothing installs the browser.** The workspace image bakes Chromium and sets `CHROME_PATH`, which
is what the gate's prerequisite probe resolves and what `playwright.config.ts` points
`executablePath` at. There is no install script because there is nothing to install.

**A stray listener on 8788 answers *as* the browser suite's server.** The suite's `beforeEach`
refuses a server naming any other origin, which is what that hits. 8787 is the application's own
dev server on `0.0.0.0`; 8788 is the browser slot the canon's `TESTING.md` reserves.

## See also

[`CLAUDE.md`](CLAUDE.md) for the architecture, the layer rules and the toolchain. Every governing
rule is in the fleet canon, which ships in the installed package under `node_modules/@y-core/forge/warden/canon/`.
