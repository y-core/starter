# CLAUDE.md

A Cloudflare Workers application on `@y-core/forge` — the fleet's **starter**, and its proof that the shared library is sufficient for a Worker app
on its own: fetch-router over Tailwind v4 and HTMX, rendered SSR, with static assets in `public/` served by Wrangler. While
`config/features.config.ts` exists, this working tree is the **demonstrator**: the starter plus the optional features that manifest lists.

The rules are the governing documents, served by warden: `knowledge_search` and `knowledge_read`, or `warden search --dependency` and
`warden read <id>`. Search before inferring one (`AGENT_GUIDE.md` §1), and cite the canon by document and section. **This repository adds no
governing document and keeps no `docs/`**: a ruling that binds only this app is a budgeted comment at the code it governs, and one that would bind
every forge app is filed against forge. A brief to a built-in subagent (Explore, Plan, general-purpose) tells it to search warden first
(`AGENT_GUIDE.md` §1).

Agents are `cc-plan` → `cc-dev` → `cc-test`, with `cc-doc`, `cc-tester` and `cc-reviewer`. A task moved to review ends with the `handoff` skill,
which records its scope and dispatches `cc-reviewer` in a detached worktree of the task's own, `~/work/starter-review-<id>`. Reviewed work lands on
`dev`, which lives only in the clone, and reaches `origin` by promotion through the `push` skill, which pushes one sha the user approved
(`AGENT_WORKFLOW.md` §5b). A release the user asked for goes through the `release` skill, which pushes the release commit alone under its fixed
subject (`AGENT_WORKFLOW.md` §4b). A code review starts with the `warden-review` skill.

Sessions start in `/src/starter`, the repository's own checkout, and stay there. Agents work in `~/work/starter`, a clone whose `origin` is
`/src/starter`, which the workspace script makes: `bun .claude/skills/handoff/scripts/workspace.ts` prints it, and `task <id>` prints a task's
worktree. Every branch and worktree stays in the clone, and no agent edits files or runs git in `/src/starter` (`AGENT_WORKFLOW.md` §4b).

When compacting, keep the task ids and their lanes, the epic, each task's worktree path and branch, any open handoff, each in-review task's scope
and review worktree, the approved but unpushed sha with its subject, and the last check.

## Checks

| Check | Command | When |
| --- | --- | --- |
| Interim | `bun run verify:static` | While writing — every step that judges the source without running it |
| Task | `bun run verify:unit` | Before a task moves to review; yours to run |
| Integrate | `bun run verify:unit` on the merged tree, through the check cache | On a clean verdict, before a task lands on `dev`; the integrate script runs it |
| Promotion | `bun run verify` on the approved sha | Before every push to `main`, a hotfix and a release commit included — sent to `cc-tester` |
| Browser spec | `bun run test:browser -- <spec>`, one spec | Only where a UI change needs confirming (`TESTING.md` §6e) |

Not findable from `package.json`: `bun run verify --only <step>` runs one step, and `bun run verify --list` prints a tier's steps. The steps live
in `config/steps.config.ts`: `cloudflareWorkerSteps()`, merged with `wardenAppSteps()` and the rows the canon has an app add itself — the comment
budget (`FORGE_CONSUMPTION.md` §1d) and the cross-engine browser run (`TESTING.md` §6e). This app proves the preset sufficient, so any other row
it needs is a bug report against the preset. `static` accepts a types-only `.forge/assets.ts` that every later tier fails. `verify:scheduled`
belongs to the release command and the daily cron; agents run it only through a release the user asked for.

Use `oxlint` (not `eslint`), `bun fmt` (not `prettier` or `oxfmt`), `bun check` (not `tsc`), and the hand-written `.types/` stubs — never
`bun-types`, which overrides DOM's `fetch` type. `bun run dev` builds assets and starts `forge cf dev`; `bun run build:assets` is the production
asset build.

**`@y-core/forge` is the released tarball `bun i` installs, and nothing else.** To work on forge and this app together, `bun run dev:forge` packs
`/src/forge` as it would publish and extracts it over `node_modules/@y-core/forge`, and syncs nothing where `/src/forge` is absent, as in a
`~/work` clone; re-run it after every `bun i` and every forge edit, and undo it with `bun i`. Never point the dependency at a
`codeload.github.com` snapshot or a `file:` directory: the first ships forge's tests and configs, the second leaves symlinks an editor outside
the container cannot follow.

## Architecture

**One composition root.** `src/worker.ts` exports `createWorker(security: SecurityHeadersOptions)`, which calls `createApp`, `registerMiddleware`,
`registerRoutes` and `applyAssets` in that order (`APP_ARCHITECTURE.md` §1b), and exports the app by name so a test reaches `app.request`. What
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

- **`src/email/`**: the MailChannels service and the `EMAIL_*` configuration; it joins its config
  entries into `src/app/config.ts` by an `Object.assign` statement, the slice's one crossing.

<!-- feature:email:end -->
<!-- feature:turnstile:begin -->

- **turnstile** has no directory: forge owns the verify wiring, and a guarded form states
  `turnstile: {}`. The slice's lines are the widget origins in the production CSP and its secrets in
  `wrangler.jsonc`.

<!-- feature:turnstile:end -->
<!-- feature:auth:begin -->

- **`src/auth/`**: sign-in, the account and admin pages, and forge's auth groups; it joins its config
  entries into `src/app/config.ts` by an `Object.assign` statement. `src/worker.ts` hands
  `createAuthMiddleware` its guarded routes, its 403 renderer and its notifier — the revealing one in
  `auth.notify.dev.ts` comes through `#app/relax` — so the middleware imports none of them. The
  first-admin claim sits behind one administrator approval, built once per worker by
  `createAuthApproval` and handed to both its guard groups and the prompt `registerAuth` mounts; its
  code is the `ADMIN_APPROVAL_CODE` secret. Its store and stale-TOTP purges run on the worker module's
  `scheduled` member — a second entry point, which has nowhere else to live.

<!-- feature:auth:end -->
<!-- feature:db:begin -->

- **`src/db/`**: the `DB` binding, with its middleware in the global chain and its check on the health route; `config/db/`
  holds its migrations, seeds and snapshot, which a curated copy composes afresh.

<!-- feature:db:end -->
<!-- feature:rate-limit:begin -->

- **`src/rate-limit/`**: the one `rateLimitPolicy` every contact and auth route shares, and the
  `RATE_LIMITER` binding it contributes to the global chain (`WORKERS_PLATFORM.md` §3b).

<!-- feature:rate-limit:end -->

## Where new code goes

Put code in the layer its concern belongs to — concern first, then latency, then thread cost (`APP_ARCHITECTURE.md` §4a) — reuse an export
before adding one, and never duplicate a capability forge provides (`FORGE_CONSUMPTION.md` §1a). **Tests live in `tests/`, one directory per
question:** `tests/unit/` a module alone, `tests/seam/` through the composition root, `tests/workerd/` under wrangler's harness, `tests/browser/`
in a real browser; a spec's filename matches the source it covers. A dotted compound names a variant of a module (`home.content.ts`,
`auth.notify.ts`); anything else multi-word is kebab-case.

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
| client behaviour | a mounted scope in `src/client/`, registered from `main.ts` | `BOUNDARIES.md` §1b |
| a theme token | `src/assets/tailwind.css` — registered, never inlined | `FORGE_CONSUMPTION.md` §5b |
| a test | `tests/`, in the set decided by what the test needs | `TESTING.md` §2a |
| a build-time config module — assets, gate step table | `config/<concern>.config.ts`; data those modules share, a plain `.ts` beside them | `CONFIG_BASELINE.md` §6 |
| a capability a second application would want | upstream in `@y-core/forge`, not a local helper | `FORGE_CONSUMPTION.md` §3a |
| a rule, a ruling, a catalog or an accepted risk | a budgeted comment at the code it governs, or upstream in forge | `AGENT_GUIDE.md` §6d |

`config/` ships to no runtime and sits outside `tsconfig.json`'s `include`, so it never widens the type program.

<!-- feature:db:begin -->

- **A schema change goes to a desired-state `.sql` file**, which the app's first table adds to
  `config/db.config.ts`'s `schemas`, then `bun run db:compose` — a migration is never hand-written.

<!-- feature:db:end -->
