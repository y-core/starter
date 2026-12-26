# forge-starter

A Cloudflare Workers application on [`@y-core/forge`](https://github.com/y-core/forge) — the
fleet's starter, and its proof that the shared library is sufficient for a Worker app on its own.
This file is the day-one guide for running, curating and deploying it.

<!-- feature:auth:begin -->

**Clone auth-forge beside starter first:** `bun run dev` starts it too, as [Signing in](#signing-in) explains.

<!-- feature:auth:end -->

## Getting started, behind devctl

Set the local secrets first, as Secrets below says. `devctl` is a host command: run it on the host, not in the workspace.

```sh
devctl up starter
```

Then browse **[the devbox site](https://starter.devbox.test:8443)**. The same URL works from inside the container, so
a link you paste from a terminal is the link you open in a browser.

devctl registers the site from the `dev` block in `wrangler.jsonc`. The proxy needs one local override in the gitignored
`.forge/settings.json`: the devbox origin, which `forge cf dev` then passes as `SITE_ORIGIN`:

```json
{ "dev": { "origin": "https://starter.devbox.test:8443" } }
```

## Getting started, without the proxy

```sh
bun install
bunx forge cf secret status   # what is left to set up locally, as Secrets below says
bun run dev
```

Browse **[the local site](https://127.0.0.1:8787)** and accept the self-signed certificate.

## Start your own app

While `config/features.config.ts` exists, this tree is the demonstrator: the starter plus the optional
features that manifest lists. To start a project from it, clone it, install, and curate a copy
holding only the features you want:

```sh
git clone https://github.com/y-core/starter.git starter && cd starter
bun install
bunx forge curate --list                    # the features, and what each requires
bunx forge curate ../my-app --keep contact  # contact and what it requires; every other feature dropped
cd ../my-app && git init && bun i && bun fmt && bunx warden sync
bun run build:assets && bun run verify
```

The gate fails on a copy that skips one of these. It reads the copy's git work tree, the lines around a dropped feature can fall out of format,
and the synced agents name the checkout they work in.

`--drop showcase` instead drops showcase and everything that requires it. What the copy holds and every flag are forge's
`src/tooling/curate/README.md`, section "Running a curation".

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

The steps and their tiers are `config/steps.config.ts`. `verify:scheduled` runs Firefox and WebKit as well, on devctl's
`playwright-compat` server, and fails without it.

`bun run test:browser` starts its own `forge cf dev --tests` server on the committed secret fixtures (forge's
`src/tooling/playwright/README.md`). To watch the same pages by hand, stop `test:browser`, which wants the same port, and run
`bun run build:assets && bunx forge cf dev --tests`.

## Secrets

`src/app/secrets.ts` declares every secret the Worker reads. Local values live in the gitignored
`.forge/secrets/`; tests read the committed `src/app/secrets.fixtures.ts`. Ask forge what is left to set up:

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
`AUTH_CLIENT_SECRET` is this app's client secret on the auth host, which never displays it. To mint one,
run `forge auth client add` from the auth host's checkout, with `--app` pointing here. It writes the secret
into this app's local secrets and prints the client id to set as `AUTH_CLIENT_ID`. Name neither `--env` nor
`--app-env`: this app deploys no named environment. The rest is forge's `src/tooling/auth/README.md`.
<!-- feature:auth:end -->

<!-- feature:turnstile:begin -->
The Turnstile secret fixture is Cloudflare's always-pass testing secret, which passes only in a `forge cf dev`
build. To use it locally, pair it with Cloudflare's always-pass testing site key, `1x00000000000000000000AA`, or
set the keys of a widget of your own.
<!-- feature:turnstile:end -->

<!-- feature:showcase:begin -->
`SHOWCASE_WEBHOOK_SECRET` is optional. To delete it from a deployed Worker, follow forge's `src/tooling/cf/README.md`,
section "Retiring an optional secret".
<!-- feature:showcase:end -->

<!-- feature:auth:begin -->

## Signing in

This app holds no accounts: it signs its visitors in at the auth host named by `AUTH_ISSUER`, over the
`AUTH` service binding, forge's central mode (`AUTH_CENTRAL.md` §1). Under `bun run dev` the binding reaches
auth-forge's dev Worker, which `bun run dev` starts first on the same machine, as
[the integration playbook's What runs where](tests/integration/auth/README.md#what-runs-where) describes.
`/admin/backups` admits a user whose grant on this client carries the `admin` role, which the auth host's
client members page assigns.
<!-- feature:auth:end -->

## Deploying

**Production deploys only through Workers Builds, whose deploy command is `forge cf apply --commit`.** Anywhere else, `bunx forge cf apply`
without `--commit` prints the plan and changes nothing. Its steps are forge's `src/tooling/cf/README.md`, section "Running the checks in the
deploy pipeline".

**This template defines no `cf:*` script**, because every resource id in `wrangler.jsonc` is a local placeholder (forge's `CONFIG_BASELINE.md`
§4). A fork adds them in the commit that gives it real ids. On your own machine the credentials go in the shell, never in a file.

**Every production deploy syncs the zone**, because `config/site.config.ts` declares a `zone`. While that block stays, each deploy fails without
`CLOUDFLARE_ZONE_ID`. A fork with no routed zone yet removes the `zone` block from `config/site.config.ts`, together with
`tests/unit/site.config.test.ts`, which fails without it.

**Route the Worker onto the zone in one commit.** Set `routes` in `wrangler.jsonc`, relax `exposure: { require: "unroutable" }` in
`config/steps.config.ts`, and set `SITE_ORIGIN` in `src/app/config.ts` to that origin. `config/site.config.ts` derives the allowed paths from
every route map. Before the first deploy, compare and write the rules from your shell:

```sh
export CLOUDFLARE_ZONE_ID=… CLOUDFLARE_API_TOKEN=…
bunx forge cf sync zone            # compare the zone's rules with config/site.config.ts, change nothing
bunx forge cf sync zone --commit   # write them
```

**Sync the zone, then push, then deploy.** Allowing a route early is harmless; deploying a route the zone does not allow challenges every real
visitor. Run it without `--commit` first, and confirm that every rule added in the dashboard reads `kept`. The token holds the zone permissions
the deploy token table below lists. For the rest, such as a code 10000 failure, see forge's `src/tooling/cf/README.md`, section "Reconciling zone
rules".

<!-- feature:db:begin -->

**Create the database before the first deploy.** `forge cf sync` holds the account to `wrangler.jsonc`, with the credentials forge's
`src/tooling/cf/README.md`, section "Setting up credentials", lists:

```sh
export CLOUDFLARE_API_TOKEN=…
bunx forge cf sync            # report what differs, change nothing
bunx forge cf sync --commit   # create and write the ids
```

The commit also creates `forge-starter-backups`, the `BACKUPS` bucket `bun run db:backup` writes its dumps to.

A jurisdiction and a preview database are optional. Forge's `src/tooling/cf/README.md`, section "Setting up a D1 database", says how to set each;
the `database_name` here is `forge-starter`.

**The deploy applies the deployed database's pending migrations** before it deploys (forge's `DATABASE_MANAGEMENT.md` §9a), so the build's
token holds `Account → D1 → Edit` too. Before you merge a change that adds a migration, rehearse that step from your shell with such a token:

```sh
bunx forge db migrate --target remote --dry-run
```

The dry run writes nothing, and passes only where the deploy's migrate step would (forge's `DATABASE_MANAGEMENT.md` §6d).
<!-- feature:db:end -->

**Set up the Workers Builds connection in the dashboard, under Settings > Build.** Set `CLOUDFLARE_API_TOKEN` as a build secret and
`CLOUDFLARE_ZONE_ID` as a build variable. Set the build command to the install and the asset build ending in the gate, so a failing gate stops
the build before the deploy command runs:

```sh
bun install --frozen-lockfile && bun run build:assets && bunx forge verify
```

Set the deploy command to:

```sh
bunx forge cf apply --commit
```

Set the non-production branch deploy command to `bunx forge cf preview`. The `previews` block in `wrangler.jsonc` is empty, and a preview takes
its vars and resource bindings from that block alone. Fill it before you turn previews on in Workers Builds (forge's
`src/tooling/cf/README.md`, section "Deploying").

**`forge cf apply` takes no `--env`**, and this app declares no named environment but the local `dev` and `test`. To add one, follow the chain in
forge's `src/tooling/cf/README.md`, section "Running the checks in the deploy pipeline".

**The deploy token is user-scoped.** For `forge cf apply --commit` it holds:

| Permission | Needed by |
| --- | --- |
| `Account → Workers Scripts → Edit` | the secrets, sync and deploy steps |
| `Zone → Zone WAF → Edit` and `Zone → Dynamic Redirect → Edit`, with `Zone → Zone → Read` and `Account → Account Rulesets → Edit` | the zone step |
| Edit on each other resource type `wrangler.jsonc` declares, and `Workers CI → Write` | the sync step, as forge's `src/tooling/cf/README.md`, section "Setting up credentials", lists them |

**The pipeline never deletes a secret.** To delete a stale one, run `forge cf sync --commit --prune` with its name. For a key
root's slot or a key ring, use `--prune-key` (forge's `src/tooling/cf/README.md`, section "Running the checks in the deploy pipeline").

`public/` is generated and gitignored, so never force a deploy past a failed asset build.

## Gotchas

**If the browser uses an origin that `SITE_ORIGIN` does not name, every form POST fails the origin check with a 403**, because
`allowedOrigins` derives from it. `forge cf dev` sets `SITE_ORIGIN` to the origin it serves, or to a profile's `origin` in
`.forge/settings.json`, as the devbox does. `FORGE_DEV_ORIGINS` under `dev.vars` admits a second origin (`WORKERS_PLATFORM.md` §4e).
Production falls through to the literal in `src/app/config.ts`.

**Nothing installs the browser.** The workspace image bakes Chromium and sets `CHROME_PATH`, which `playwright.config.ts` uses.

**A stray listener on the browser suite's port answers *as* its server**, and the suite refuses it for naming another origin. Stop the
stray listener.

## See also

- [`CLAUDE.md`](CLAUDE.md): the architecture, where new code goes, and the checks.
- The fleet canon, every governing rule, in `node_modules/@y-core/forge/warden/canon/`.
