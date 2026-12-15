# CLAUDE.md

A Cloudflare Workers application on `@y-core/forge` — the fleet's **starter**, and its proof that the shared library is sufficient for a Worker app
on its own: fetch-router over Tailwind v4 and HTMX, rendered SSR, with static assets in `public/` served by Wrangler. While
`config/features.config.ts` exists, this working tree is the **demonstrator**: the starter plus the optional features that manifest lists.

The rules are the governing documents: the canon, which ships in the installed package under `warden/canon/` (`warden/CATALOGUE.md` lists it),
and forge's consumer docs in the installed package's `docs/`. Cite the canon by document and section (`AGENT_GUIDE.md` §1). **This repository
adds no governing document and keeps no `docs/`**: a ruling that binds only this app is a budgeted comment at the code it governs, and one that
would bind every forge app is filed against forge.

Agents are `cc-plan` → `cc-dev` → `cc-test`, with `cc-doc`, `cc-tester`, `cc-prereview` and `cc-reviewer`. A task moved to review ends with the
`handoff` skill, which records its scope, `uncommitted` or `HEAD~<n>..HEAD`, and dispatches `cc-reviewer` to review it in place. On a clean verdict
`cc-tester` runs the full gate, and the task is committed on `main` once the user approves the commit; the user pushes (`AGENT_WORKFLOW.md` §5b). A
release the user asked for goes through the `release` skill, which commits and tags the release on `main` (`AGENT_WORKFLOW.md` §4b). A code review
starts with the `warden-review` skill.

Sessions and agents work in `/src/starter`, the repository's own checkout, on `main`, one handoff at a time. No agent commits without the user's
approval, and none pushes, switches branch or makes a worktree (`AGENT_WORKFLOW.md` §4b).

When compacting, keep the task ids and their lanes, the epic, any open handoff, each in-review task's scope, the reviewed but uncommitted task
awaiting approval, and the last check.

## Checks

| Check | Command | When |
| --- | --- | --- |
| Interim | `bun run verify:static` | While writing — every step that judges the source without running it |
| Task | `bun run verify:unit` | Before a task moves to review; yours to run |
| Approval | `bun run verify` on the reviewed tree | Before the user approves a commit — sent to `cc-tester`; a release is gated by `verify:scheduled` in the release command instead |
| Browser spec | `bun run test:browser -- <spec>`, one spec | Only where a UI change needs confirming (`TESTING.md` §6e) |

Not findable from `package.json`: `bun run verify --only <step>` runs one step, and `bun run verify --list` prints a tier's steps. The steps live
in `config/steps.config.ts`: `createCloudflareWorkerSteps()`, merged with `createWardenAppSteps()` and the rows the canon has an app add
itself — the comment budget (`FORGE_CONSUMPTION.md` §1d) and the cross-engine browser run (`TESTING.md` §6e). This app proves the preset
sufficient, so any other row it needs is a bug report against the preset. `static` accepts a types-only `.forge/assets.ts` that every later
tier fails. `verify:scheduled` belongs to the release command and the daily cron; agents run it only through a release the user asked for.
`bun run verify --json` prints only the failures, and `warden check --diff HEAD` runs the register's review patterns over the uncommitted
change.

Use `oxlint` (not `eslint`), `bun fmt` (not `prettier` or `oxfmt`), `bun check` (not `tsc`), and the hand-written `.types/` stubs — never
`bun-types`, which overrides DOM's `fetch` type. `bun run dev` (`scripts/dev.ts`) starts the Workers the app's bindings reach, then builds
assets and starts `forge cf dev`, passing it any flags after `--`; `bun run build:assets` is the production asset build.

**`@y-core/forge` is the released tarball `bun i` installs, and nothing else.** To work on forge and this app together, `bun run dev:forge` packs
`/src/forge` as it would publish and extracts it over `node_modules/@y-core/forge`, and syncs nothing where `/src/forge` is absent, as in a
clone without it; re-run it after every `bun i` and every forge edit, and undo it with `bun i`. Never point the dependency at a
`codeload.github.com` snapshot or a `file:` directory: the first ships forge's tests and configs, the second leaves symlinks an editor outside
the container cannot follow.

## Architecture

**One composition root.** `src/worker.ts` exports `createWorker(security, env)`, which calls `createApp`, `registerMiddleware`, `registerRoutes`
and `applyAssets` in that order (`APP_ARCHITECTURE.md` §1b); the worker module builds it per isolate from the first request's `env`, and a
test builds its own against the env it drives and reaches `app.request`. What
development adds is a module the build selects: `createWorker` reads `#app/relax`, whose `forge-dev` target `src/app/relax.dev.ts` layers the
live-reload hash onto the CSP and whose `default`, `src/app/relax.strict.ts`, adds nothing. **A `*.dev.ts` module is what only that target mounts**,
such as the `/logs` viewer, and `validate-dev-boundary` and `validate-dev-bundle` keep every one out of a
deploy. An enumerable fact is read off the file that owns it: routes in `src/routes.ts`, config in `src/app/config.ts`, bindings in
`wrangler.jsonc`, the guard chain in `src/app/middleware.ts`, tokens in `src/assets/tailwind.css`.

- **Optional features are vertical slices, and `config/features.config.ts` is their one list while it exists.** Each owns its `src/<feature>/`,
  which mirrors the layer names inside itself, and its specs in `tests/<set>/<feature>/`, plus the lines in the seam files the manifest names, each
  ending in a `feature:<feature>` comment or inside a `begin`/`end` region. `bunx forge curate --list` prints the graph. The core never imports a
  slice, save the crossings `validate-import-boundary` holds; a slice contributes through the navbar (forge's `createPrimaryNav`, typed as
  `AppPrimaryNav`), the `home` slot of forge's `createContributionSlots`, a check on `createHealthChecks` and a `MiddlewareContribution`
  rather than being imported.

<!-- feature:showcase:begin -->

- **`src/showcase/`**: demonstrations of forge capabilities go here, in the layer directory their
  concern belongs to; `src/showcase/model/` holds constants shared by its SSR views and client code. It
  joins its config entries into `src/app/config.ts` by an `Object.assign` statement, and its KV cache page
  shows a notice instead of a cached value when the optional `SHOWCASE_KV` binding is absent.

<!-- feature:showcase:end -->
<!-- feature:contact:begin -->

- **`src/contact/`**: the enquiry form, and the enquiry it composes and hands to the email slice.

<!-- feature:contact:end -->
<!-- feature:email:begin -->

- **`src/email/`**: the mailer, forge's MailChannels transport signed with this deployment's sender
  name, and the `EMAIL_*` configuration; it joins its config entries into `src/app/config.ts` by an
  `Object.assign` statement, the slice's one crossing.

<!-- feature:email:end -->
<!-- feature:turnstile:begin -->

- **turnstile** has no directory: forge owns the verify wiring, and a guarded form states
  `turnstile: {}`. The slice's lines are the widget origins in the production CSP and its secrets in
  `wrangler.jsonc`.

<!-- feature:turnstile:end -->
<!-- feature:auth:begin -->

- **`src/auth/`**: the relying half of central auth over forge's `createAuthRelying` kit — accounts, sign-in,
  passkeys and the first administrator live on the auth host `AUTH_ISSUER` names, reached over the `AUTH`
  service binding. It joins its config entries into `src/app/config.ts` by an `Object.assign` statement,
  mounts the kit's sign-in, callback, step-up and global sign-out routes under `/auth`, builds every URI it
  hands the auth host on `SITE_ORIGIN`, and gates `/admin/backups` on the client's `admin` role.
  `src/worker.ts` builds the kit from the first `env` and hands `createAuthMiddleware` it and the refusal
  pages, so the middleware imports no controller. The kit's deletion pull runs on the worker module's
  `scheduled` member — a second entry point, which has nowhere else to live. `tests/integration/auth/` signs
  in at a real auth-forge beside starter, as the scheduled row `test:integration`; its `README.md` is the
  manual playbook.

<!-- feature:auth:end -->
<!-- feature:db:begin -->

- **`src/db/`**: the `DB` binding, with its middleware in the global chain and its check on the health route; `config/db/`
  holds its migrations, seeds and snapshot, which a curated copy composes afresh.

<!-- feature:db:end -->
<!-- feature:rate-limit:begin -->

- **`src/rate-limit/`**: `rateLimitPolicy`, the strict per-caller budget, and the `RATE_LIMITER` binding it
  contributes to the global chain (`WORKERS_PLATFORM.md` §3b).

<!-- feature:rate-limit:end -->

## Where new code goes

Put code in the layer its concern belongs to — concern first, then latency, then thread cost (`APP_ARCHITECTURE.md` §4a) — reuse an export
before adding one, and never duplicate a capability forge provides (`FORGE_CONSUMPTION.md` §1a). **Tests live in `tests/`, one directory per
question:** `tests/unit/` a module alone, `tests/seam/` through the composition root, `tests/workerd/` under wrangler's harness, `tests/browser/`
in a real browser; a spec's filename matches the source it covers. A dotted compound names a variant of a module (`home.content.ts`,
`secrets.fixtures.ts`); anything else multi-word is kebab-case.
<!-- feature:auth:begin -->
`tests/integration/` is the cross-Worker set, a real browser against starter and a real auth-forge. Its scheduled row `test:integration`
fails where `AUTH_FORGE_DIR` (default `../auth-forge`) holds no checkout, so `verify:scheduled` needs one wherever the release or the cron runs.
<!-- feature:auth:end -->

| Adding… | Goes to | Recipe |
| --- | --- | --- |
| a page or a form endpoint | a route in `src/routes.ts`, bound to a controller in `src/controllers/` | `APP_ARCHITECTURE.md` §5a |
| a route or helper only development may serve | a `*.dev.ts` beside its concern, reached through `#app/relax` | `APP_ARCHITECTURE.md` §1c |
| a guard on a route | that route's middleware list — never inline in a controller | `BOUNDARIES.md` §2b |
| global middleware | `src/app/middleware.ts`, in the order the boundaries doc sets | `BOUNDARIES.md` §2a |
| a call to an external API | a module in `src/<feature>/services/`, taking typed domain shapes | `APP_ARCHITECTURE.md` §2a |
| a domain shape or its validation schema | `src/model/` | `BOUNDARIES.md` §3a |
| rendered markup | `src/views/` — no fetching, no config reads, no business rules | `APP_ARCHITECTURE.md` §2d |
| an SSR component | a forge `ui/core` primitive composed in `src/views/` | `FORGE_CONSUMPTION.md` §1b |
| a configured scalar or a new binding | `src/app/config.ts`, read through the validated accessor | `APP_ARCHITECTURE.md` §3a |
| client behavior | a mounted scope in `src/client/`, registered from `main.ts` | `BOUNDARIES.md` §1b |
| a theme token | `src/assets/tailwind.css` — registered, never inlined | `FORGE_CONSUMPTION.md` §5b |
| a test | `tests/`, in the set decided by what the test needs | `TESTING.md` §2a |
| a build-time config module — assets, gate step table | `config/<concern>.config.ts`; data those modules share, a plain `.ts` beside them | `CONFIG_BASELINE.md` §6 |
| a capability a second application would want | upstream in `@y-core/forge`, not a local helper | `FORGE_CONSUMPTION.md` §3a |
| a rule, a ruling, a catalog or an accepted risk | a budgeted comment at the code it governs, or upstream in forge | `AGENT_GUIDE.md` §6d |

`config/` ships to no runtime: `tsconfig.config.json`, the build-time program, compiles it with `playwright.config.ts`, outside both the
Worker program over `src/` and the node program over `tests/` (`CONFIG_BASELINE.md` §1).

<!-- feature:db:begin -->

- **A schema change goes to a desired-state `.sql` file**, which the app's first table adds to
  `config/db.config.ts`'s `schemas`, then `bun run db:compose` — a migration is never hand-written.

<!-- feature:db:end -->
