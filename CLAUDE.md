# CLAUDE.md

A Cloudflare Workers application on `@y-core/forge`: the fleet's **starter**, and its proof that the shared library alone is sufficient for a Worker
app. It uses fetch-router, Tailwind v4 and HTMX, rendered SSR. While `config/features.config.ts` exists, this working tree is the
**demonstrator**: the starter plus the optional features that manifest lists.

The rules are the governing documents: the canon, which ships in the installed package under `warden/canon/` (`warden/CATALOGUE.md` lists it),
and forge's consumer docs in the installed package's `docs/`. Cite the canon by document and section (`AGENT_GUIDE.md` §1). **This repository
adds no governing document and keeps no `docs/` and no register**, because it owns no ruling another repository would cite. A ruling that binds
only this app is a budgeted comment at the code it governs, and one that would bind every forge app is filed against forge. Put each fact in its
one home (`AGENT_GUIDE.md` §8).

**An export whose name and type say everything carries no TSDoc, and no comment carries a `@public` or `@internal` tag.**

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

Not findable from `package.json`: `bun run verify --only <step>` runs one step, `bun run verify --list` prints a tier's steps, and
`bun run verify --json` prints only the failures. The steps live in `config/steps.config.ts`. `static` accepts a types-only `.forge/assets.ts`
that every later tier fails. `verify:scheduled` belongs to the release command and the daily cron; agents run it only through a release the user
asked for. `warden check --diff HEAD` runs the register's review patterns over the uncommitted change.

Use `bun lint` (not `oxlint` or `eslint`), `bun fmt` (not `prettier` or `oxfmt`), `bun check` (not `tsc`), and the hand-written `.types/`
stubs — never `bun-types`, which overrides DOM's `fetch` type. `bun run dev` starts the Workers the app's bindings reach, then builds assets and
starts `forge cf dev`, passing it any flags after `--`.

**`@y-core/forge` is the released tarball `bun i` installs, and nothing else.** To work on forge and this app together, run `bun run dev:forge`,
which extracts a packed `/src/forge` over `node_modules/@y-core/forge`. Re-run it after every `bun i` and every forge edit, and undo it with
`bun i`. Never point the dependency at a `codeload.github.com` snapshot, which ships forge's tests and configs, or at a `file:` directory, whose
symlinks an editor outside the container cannot follow.

## Architecture

**One composition root.** `createWorker` in `src/worker.ts` (`APP_ARCHITECTURE.md` §1) is built per isolate from the first request's `env`;
a test builds its own against the env it drives and reaches `app.request`. What development adds comes through `#app/relax`: its `forge-dev`
target is `src/app/relax.dev.ts` and its `default` is `src/app/relax.strict.ts` (`APP_ARCHITECTURE.md` §1c). **A `*.dev.ts` module is what only
that target mounts**, and `validate-dev-boundary` and `validate-dev-bundle` keep every one out of a deploy.

- **Optional features are vertical slices, and `config/features.config.ts` is their one list while it exists.** Each owns its `src/<feature>/`,
  which mirrors the layer names inside itself, and its specs in `tests/<set>/<feature>/`. It also owns lines in the seam files the manifest names,
  each ending in a `feature:<feature>` comment or inside a `begin`/`end` region. The core never imports a slice, save the `crossings` in
  `config/steps.config.ts`. A slice joins any config entries into `src/app/config.ts` by an `Object.assign` statement. It contributes through the
  nav, the `home` slot, the health checks and the `MiddlewareContribution` list that `src/worker.ts` builds.

<!-- feature:showcase:begin -->

- **`src/showcase/`**: demonstrations of forge capabilities go here, in the layer directory their
  concern belongs to; `src/showcase/model/` holds constants shared by its SSR views and client code.

<!-- feature:showcase:end -->
<!-- feature:contact:begin -->

- **`src/contact/`** composes the enquiry; the email slice delivers it.

<!-- feature:contact:end -->
<!-- feature:email:begin -->

- **`src/email/`**: the armed dev build delivers no mail. It sends into forge's dev mailbox at `/__dev/mail`,
  read with the `DEV_MAILBOX_TOKEN` bearer.

<!-- feature:email:end -->
<!-- feature:turnstile:begin -->

- **turnstile** has no directory: forge owns the verify wiring, and a guarded form states
  `turnstile: {}`. The slice's lines are the widget origins in the production CSP and its secrets in
  `wrangler.jsonc`.

<!-- feature:turnstile:end -->
<!-- feature:auth:begin -->

- **`src/auth/`**: the relying half of central auth (`AUTH_CENTRAL.md` in forge's docs). Accounts, sign-in,
  passkeys and the first administrator live on the auth host `AUTH_ISSUER` names, reached over the `AUTH`
  service binding. `src/worker.ts` hands `createAuthMiddleware` the refusal pages, so the middleware imports
  no controller.

<!-- feature:auth:end -->
<!-- feature:db:begin -->

- **`src/db/`**: `config/db/` holds its migrations, seeds and snapshot, which a curated copy composes afresh.

<!-- feature:db:end -->
<!-- feature:rate-limit:begin -->

- **`src/rate-limit/`**: `rateLimitPolicy` is the strict per-caller budget (`WORKERS_PLATFORM.md` §3b).

<!-- feature:rate-limit:end -->

## Where new code goes

Put code in the layer its concern belongs to: concern first, then latency, then thread cost (`APP_ARCHITECTURE.md` §4). Reuse an export before
adding one, and never duplicate a capability forge provides (`FORGE_CONSUMPTION.md` §1a).

**Tests live in `tests/`, one directory per question:** `tests/unit/` a module alone, `tests/seam/` through the composition root, `tests/workerd/`
under wrangler's harness, `tests/browser/` in a real browser. A spec's filename matches the source it covers. A dotted compound names a variant of
a module (`home.content.ts`, `secrets.fixtures.ts`); anything else multi-word is kebab-case.
<!-- feature:auth:begin -->
`tests/integration/auth/` is the cross-Worker set, a real browser against starter and a real auth-forge. Its scheduled row `test:integration`
fails where `AUTH_FORGE_DIR` (default `../auth-forge`) holds no checkout, so `verify:scheduled` needs one wherever the release or the cron runs.
<!-- feature:auth:end -->

| Adding… | Goes to | Recipe |
| --- | --- | --- |
| a page or a form endpoint | a route in `src/routes.ts`, bound to a controller in `src/controllers/` | `APP_ARCHITECTURE.md` §5a |
| a route or helper only development may serve | a `*.dev.ts` beside its concern, reached through `#app/relax` | `APP_ARCHITECTURE.md` §1c |
| a guard on a route | shape, origin or an address-keyed limit: a chain guard group; one route's identity, or a check needing the matched route: that route's middleware list — never inline in a controller | `BOUNDARIES.md` §2b |
| global middleware | `src/app/middleware.ts`, in the order the boundaries doc sets | `BOUNDARIES.md` §2a |
| a call to an external API | a module in `src/<feature>/services/`, taking typed domain shapes | `APP_ARCHITECTURE.md` §2a |
| a domain shape or its validation schema | `src/model/` | `BOUNDARIES.md` §3a |
| rendered markup | `src/views/` — no fetching, no config reads, no business rules | `APP_ARCHITECTURE.md` §2d |
| an SSR component | a forge `ui/core` primitive composed in `src/views/` | `FORGE_CONSUMPTION.md` §1b |
| a configured scalar or a new binding | `src/app/config.ts`, read through the validated accessor | `APP_ARCHITECTURE.md` §3a |
| client behavior | a mounted scope in `src/client/`, registered from `main.ts` | `BOUNDARIES.md` §1b |
| a theme token | `src/assets/tailwind.css` — registered, never inlined | `FORGE_CONSUMPTION.md` §5 |
| a test | `tests/`, in the set decided by what the test needs | `TESTING.md` §2a |
| a build-time config module — assets, gate step table | `config/<concern>.config.ts`; data those modules share, a plain `.ts` beside them | `CONFIG_BASELINE.md` §6 |
| a capability a second application would want | upstream in `@y-core/forge`, not a local helper | `FORGE_CONSUMPTION.md` §3a |
| a rule, a ruling, a catalog or an accepted risk | a budgeted comment at the code it governs, or upstream in forge | `AGENT_GUIDE.md` §6d |

A chain guard group is declared in `src/app/middleware.ts` or in the owning slice's contribution. Guard a whole route map's identity in a group's
`guards` (forge's `AUTH_MOUNTING.md` §4).

<!-- feature:db:begin -->

- **A schema change goes to a desired-state `.sql` file**, which the app's first table adds to
  `config/db.config.ts`'s `schemas`, then `bun run db:compose` — a migration is never hand-written.

<!-- feature:db:end -->

`config/` ships to no runtime: `tsconfig.config.json` compiles it, apart from the Worker program over `src/` and the node program over `tests/`
(`CONFIG_BASELINE.md` §1).

## Which suite covers each guard

Each suite below, in `tests/seam/`, holds a case the guard allows and a case it blocks (`TESTING.md` §5a). Update the entry when a guard or its
suite moves.

- `routes`: the health check's shared secret.
- `worker`: the CORS origin allowlist on `/api/*`.

<!-- feature:rate-limit:begin -->

- `rate-limit/middleware`: the shared address-keyed limit.

<!-- feature:rate-limit:end -->
<!-- feature:contact:begin -->

- `contact/submit`: client hints (htmx-only), CSRF, origin, rate limit, Turnstile, input validation, content type and body size.

<!-- feature:contact:end -->
<!-- feature:showcase:begin -->

- `showcase/middleware`: content type, origin and rate limit, over every showcase POST.
- `showcase/markdown`: input validation, content type and body size.
- `showcase/r2-objects`: CSRF, and the signed download link.

<!-- feature:showcase:end -->
<!-- feature:auth:begin -->

- `auth/middleware`: authentication, the administrator role, step-up and the console rate limit.
- `auth/router`: the sign-in's rate limit, the callback's state and issuer, and the sign-out's CSRF, origin and content type.

<!-- feature:auth:end -->
