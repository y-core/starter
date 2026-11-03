# forge-starter

A Cloudflare Workers application on [`@y-core/forge`](https://github.com/y-core/forge) — the
fleet's starter, and its proof that the shared library is sufficient for a Worker app on its own.
fetch-router over Tailwind v4 and HTMX, rendered SSR; static assets in `public/` are served by
Wrangler.

This file is the day-one guide for a human. Agent-facing detail lives in
[`CLAUDE.md`](CLAUDE.md) and in the fleet canon, which warden indexes from the installed
`@y-core/forge` alongside that library's own documents. This repository adds no governing prose of
its own: every ruling is in the canon, or in a comment at the code it governs.

---

## Getting started, behind devctl

```sh
devctl up starter
```

Then browse **<https://starter.devbox.test:8443>**. The same URL works from inside the container, so
a link you paste from a terminal is the link you open in a browser.

Registration is auto-detected from the `dev` block in `wrangler.jsonc` — already
`local_protocol: "https"` on port 8787 — so there is nothing to register by hand.

`devctl` is a host command; it cannot be run from inside the workspace.

## Getting started, without the proxy

```sh
bun install
cp .dev.vars.example .dev.vars   # then set each secret, as Secrets below says
bun run dev
```

Browse **<https://localhost:8787>** and accept the self-signed certificate.

Wrangler serves dev over https, so `SITE_ORIGIN` must name the origin the browser actually uses.
`.dev.vars` ships the canonical devbox origin, so for the proxy-less path set the override it
documents:

```ini
SITE_ORIGIN=https://localhost:8787
```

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

`bun run test:browser` needs nothing started first: `playwright.config.ts` starts a dev server on
**8788, bound to `127.0.0.1`**, and never reuses one already listening. To watch the same pages by
hand, `bun run dev:browser` starts that server with the same port, bind address and origin override
— with `test:browser` stopped, since the two want the one port.

## Layout

| Path | Contents |
| --- | --- |
| `src/` | routes, controllers, middleware, SSR views, CSP — never ships to the browser |
| `src/model/` | typed page and site content shapes |
| `src/services/` | external integrations, reached only from a controller |
| `src/client/` | HTMX wiring and mounted scopes — the only code that runs in the browser |
| `tests/unit/` | a module in isolation |
| `tests/seam/` | driven through the composition root |
| `tests/workerd/` | under wrangler's test harness, run by Playwright's `workerd` project |
| `tests/browser/` | under a real browser |
| `config/` | build-time config: the gate's step table, the asset pipeline, the database, the retrieval set |

`src/worker.ts` is the composition root and the one Worker entry. What development adds — the
Wrangler live-reload script hash, the log viewer — comes through the `#app/relax` package
alias, whose dev target only `forge cf dev` resolves, so none of it can reach production by
construction.

## Secrets

Never commit `.dev.vars`. Locally it holds dev values; in production every secret is set with
`wrangler secret`. `.dev.vars.example` is the committed template — copy it, then generate a real
CSRF secret:

```sh
openssl rand -hex 32
```

<!-- feature:auth:begin -->
Do the same for `AUTH_KEY_RING`, `SESSION_SECRET` and `ADMIN_APPROVAL_CODE`. The approval code is the one an account presents to claim the
administrator role; the config schema rejects a missing one and one shorter than 32 characters. Production needs its own, never the dev value:

```sh
openssl rand -hex 32 | wrangler secret put ADMIN_APPROVAL_CODE
```

Changing the code ends every approval granted under the old one.
<!-- feature:auth:end -->

<!-- feature:turnstile:begin -->
The Turnstile `1x…` values in the template are Cloudflare's official test keys: the site key always
renders the widget and the secret key always passes verification. They pass only under
`forge cf dev`, which lets a check skip the hostname and action comparisons those keys cannot
satisfy; a deployed Worker refuses every submission made with them. They are safe to commit and must never
reach production.
<!-- feature:turnstile:end -->

<!-- feature:uploads:begin -->
`SIGNED_URL_KEY_RING` signs the download links the uploads page hands out. Production needs its own:

```sh
openssl rand -hex 32 | wrangler secret put SIGNED_URL_KEY_RING
```

It is a key ring, newest first, so rotation is prepending a secret. A link lives 15 minutes: drop the old secret 15 minutes after the deploy
that demoted it, and drop a leaked one at once.

`bun run cf:sync` creates the `forge-starter-uploads` bucket by name. Nothing in the Worker deletes an upload, so give the bucket a lifecycle
rule that expires `uploads/` after a day:

```sh
wrangler r2 bucket lifecycle add forge-starter-uploads expire-uploads uploads/ --expire-days 1
```

<!-- feature:uploads:end -->

<!-- feature:auth:begin -->

## Claiming the first administrator

A fresh deployment has no administrator, and the first one claims the role from the browser:

1. Sign up and sign in, finishing any second-factor enrolment you are asked for.
2. Open `/admin/elevate`. You are sent to the approval prompt first; enter the `ADMIN_APPROVAL_CODE` of the environment you are on.
3. Back on the claim page, confirm. The account is now an administrator.

The claim is offered only while no administrator exists; every later one is promoted from the Users page. Signing in or out clears an approval, so
present the code after signing in, not before. The flow is forge's: its `AUTH_FLOWS.md` §6.
<!-- feature:auth:end -->

## Deploying

**The zone allow-list applies once the Worker has a route on a zone**: `routes` in `wrangler.jsonc`, with `exposure: "unroutable"` relaxed in
`config/steps.config.ts` in the same commit, and `SITE_ORIGIN` in `src/app/config.ts` set to that origin. Until then nothing runs it and nothing
fails without it. `config/site.config.ts` derives the allowed paths from every route map, and the credentials go in the shell, never in
`.dev.vars`:

```sh
export CLOUDFLARE_ZONE_ID=… CLOUDFLARE_API_TOKEN=…
bun run cf:zone:status   # compare the zone's rules with config/site.config.ts, change nothing
bun run cf:zone:sync     # write them
```

**Sync the zone, then push, then deploy.** Allowing a route early is harmless; deploying a route the zone does not allow challenges every real
visitor. `--commit` replaces the phase's whole rule list, so a rule added in the dashboard does not survive it. The token needs
`Zone → Zone WAF: Edit` and `Zone → Zone: Read`; if both phases fail with code 10000, the missing one is `Account → Account Rulesets: Edit`. The
rest is forge's `src/tooling/cf/README.md`, section "Reconciling zone rules".

<!-- feature:db:begin -->

**Create the database before the first deploy.** `forge cf sync` holds the account to `wrangler.jsonc`, and takes its credentials from the shell
through the scripts' flags. The token must be user-scoped and hold Workers CI, since `package.json` pins `bun@`:

```sh
export CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=…
bun run cf:status   # report what differs from the account, change nothing
bun run cf:sync     # create a missing database by name and write its id into wrangler.jsonc
```

`cf:sync` also creates `forge-starter-backups`, the `BACKUPS` bucket `bun run db:backup` writes its dumps to, apart from user uploads.

A database that needs a jurisdiction or a location hint is created first, under the name the sync would give it, and `cf:sync` then adopts it by
name:

```sh
wrangler d1 create <PREFIX>_DB --jurisdiction eu
```

A preview database is created with `wrangler d1 create` and its id set as `preview_database_id` by hand; read replication is turned on in the
Cloudflare dashboard. The rest is forge's `src/tooling/cf/README.md`, section "Setting up a D1 database".

**Set the Workers Builds build command to `bun run build:assets`, and the deploy command to:**

```sh
bunx forge db migrate status --check --target remote --account-id "$CLOUDFLARE_ACCOUNT_ID" --api-token "$CLOUDFLARE_API_TOKEN" \
  && bunx wrangler deploy
```

**A deploy never applies a migration; it refuses to ship code ahead of one.** The check exits non-zero while any migration is pending on the
deployed database, so the previous Worker keeps serving. Apply each migration by hand before pushing the code that needs it:

```sh
bun run db:migrate:remote   # then push
```

Keeping the apply a human step means a preview branch or two overlapping builds can never write the deployed schema. Set
`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as build secrets; the build's token needs `Account → D1 → Read`, and the one
`db:migrate:remote` reads from your shell `Account → D1 → Edit` (forge's `DATABASE_MANAGEMENT.md` §9a). `public/` is generated and
gitignored, so never force a deploy past a failed asset build.
<!-- feature:db:end -->

## Gotchas

**`allowedOrigins` is derived from `SITE_ORIGIN` alone**, so an origin the browser uses but
`SITE_ORIGIN` does not name makes every form POST fail the origin check with a 403. Swapping
`SITE_ORIGIN` is the posture rather than a workaround (`WORKERS_PLATFORM.md` §4e); under
`forge cf dev`, `FORGE_DEV_ORIGINS` in `.dev.vars` admits a second origin at once, which no case
here needs. `rg SITE_ORIGIN` finds every place it is
set — `wrangler.jsonc` is deliberately none of them.

**`SITE_ORIGIN` and `LOG_LEVEL` are required only by `env.dev`, which `bun run dev` selects** — production declares neither, so it
falls through to the literal in `src/app/config.ts` with debug off.

**Nothing installs the browser.** The workspace image bakes Chromium and sets `CHROME_PATH`, which
is what the gate's prerequisite probe resolves and what `playwright.config.ts` points
`executablePath` at. There is no install script because there is nothing to install.

**A stray listener on 8788 answers *as* the browser suite's server.** The suite's `beforeEach`
refuses a server naming any other origin, which is what that hits. 8787 is the application's own
dev server on `0.0.0.0`; 8788 is the browser slot the canon's `TESTING.md` reserves.

## See also

[`CLAUDE.md`](CLAUDE.md) for the architecture, the layer rules and the toolchain. Every governing
rule is in the fleet canon, reachable with `warden search` or the `knowledge_search` MCP tool.
