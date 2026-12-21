import { resolveAppRoot } from "@y-core/forge/tooling/cli";
import { DEFAULT_FEATURE_MANIFEST } from "@y-core/forge/tooling/curate";
import {
  createAppContrastConfig,
  createCloudflareWorkerSteps,
  createCommentBudgetStep,
  createConstantCasingStep,
  createCrossEngineStep,
  createFakeNamesStep,
  createReachableFilesStep,
  createTestImportsStep,
  createUnusedExportsStep,
  DEFAULT_STEPS_CONFIG,
  defineStepsConfig,
  mergeTiers,
} from "@y-core/forge/tooling/gate";
import { createWardenAppSteps } from "@y-core/forge/warden/steps";

import pkg from "../package.json" with { type: "json" };
import { assetsConfig } from "./assets.config";
import { authForgeDir, hasAuthForge } from "./auth-forge"; // feature:auth
import { accepted } from "./contrast";
import { MARKDOWN } from "./markdown";

const root = resolveAppRoot();

const CLIENT_DIRS = [
  "src/client",
  "src/showcase/client", // feature:showcase
  "src/contact/client", // feature:contact
];
const SERVER_DIRS = [
  "src/app",
  "src/controllers",
  "src/views",
  "src/db", // feature:db
  "src/rate-limit", // feature:rate-limit
  ...["src/showcase/app", "src/showcase/controllers", "src/showcase/services", "src/showcase/views"], // feature:showcase
  ...["src/contact/app", "src/contact/controllers", "src/contact/services", "src/contact/views"], // feature:contact
  ...["src/email/app", "src/email/services"], // feature:email
  ...["src/auth/app", "src/auth/controllers", "src/auth/views"], // feature:auth
];
const CLIENT_SCOPES: string[] = [
  "the showcase's mounted scopes", // feature:showcase
  "the contact form's result scope", // feature:contact
];
const crossings = new Map<string, string>([
  ["src/worker.ts", "the one composition root, which mounts every slice's routes, middleware and contributions"],
  ["src/app/config.ts", "joins each slice's config entries into the one validated store by an `Object.assign` statement"],
  ...(CLIENT_SCOPES.length === 0 ? [] : [["src/client/main.ts", `the client entry, which registers ${CLIENT_SCOPES.join(" and ")}`] as const]),
]);
const OPT_INS = {
  importBoundary: { guarded: [], crossings: crossings, features: true },
  db: true, // feature:db
};

export const stepsConfig = defineStepsConfig({
  tiers: mergeTiers(
    mergeTiers(
      createCloudflareWorkerSteps({
        // Pinned rather than left at `process.cwd()`, so every row addresses this repository whatever
        // directory the gate was started from.
        root,
        sources: ["src/", "tests/", "config/", "playwright.config.ts"],
        // `tests/workerd/` and `tests/browser/` are absent by design: each of their specs starts a real
        // process, so they belong to the `scheduled` tier's `test:workerd` and `test:browser` rows instead.
        testSets: [
          // A module in isolation, no app: the config store, the email service, a view rendered directly.
          { label: "test:unit", sources: ["tests/unit/"] },
          // Driven through the composition root, which is the only way a guard chain can be observed.
          { label: "test:seam", sources: ["tests/seam/"] },
        ],
        assetConfig: "config/assets.config.ts",
        workerConfig: "wrangler.jsonc",
        // `"unroutable"` demands the values that keep this Worker off the public internet, not merely
        // that they are stated. A fork opening a public route relaxes this in the same commit.
        exposure: { require: "unroutable" },
        // `main.ts` is the esbuild entry and so the only basename the Worker's tree may name inside a
        // client directory; everything else there is bundled for the browser and has no server build.
        ssrBoundary: { clientDirs: CLIENT_DIRS, serverDirs: SERVER_DIRS, sources: ["src"], entryPoints: ["main.ts"] },
        ...OPT_INS,
        // `accepted` is `config/contrast.ts`, not forge's table: `custom.css` re-declares the gray ramp
        // `--border` resolves through, so the inherited row records a value the check does not find.
        contrast: createAppContrastConfig({ root, cssDir: "src/assets/css", tokenFiles: ["src/assets/css/custom.css"], accepted: accepted }),
        warden: true,
        browser: true,
        workerd: true,
        // feature:auth:begin
        integration: {
          requires: { tool: `auth-forge at ${authForgeDir}`, probe: hasAuthForge, hint: "set AUTH_FORGE_DIR to an auth-forge checkout" },
        },
        // feature:auth:end
        // `design.sources` stays defaulted to `["src/"]`: the top-level `sources` above names `tests/`,
        // whose specs hold deliberately self-conflicting class literals `validate-class-order` would fail.
        design: { stylesheet: "src/assets/tailwind.css", cssDir: "src/assets" },
        // `.oxfmtrc.json` ignores `**/*.md`, so this row is the only thing holding prose to a layout.
        markdown: MARKDOWN,
        // No `jsx`: the row demands a per-file pragma pair, which duplicates the `jsxImportSource` this
        // app's own `tsconfig.json` already states once for the whole tree.
      }),
      {
        static: [
          // Not a bug report against the preset: `FORGE_CONSUMPTION.md` §1d assigns this row to the
          // consuming app, because only the app knows which of its directories the budget is scanned over.
          createCommentBudgetStep({ root, sources: ["src", "config", "tests"] }),
          // The dead-code and discipline rows are opt-ins the preset does not carry; forge's gate README lists each in `static`.
          // No barrel-discipline row: app code imports declaring files, never an app `mod.ts`; only forge is reached by barrel.
          createUnusedExportsStep({
            root,
            sources: ["src", "config", "tests", "scripts", "playwright.config.ts"],
            exports: {},
            packageName: pkg.name,
          }),
          createReachableFilesStep({
            root,
            sources: ["src", "tests", "config", "scripts"],
            // Forge's commands load these by a default path; neither the db nor the env one is on a public subpath.
            appModules: [
              DEFAULT_STEPS_CONFIG,
              DEFAULT_FEATURE_MANIFEST,
              "config/env.config.ts",
              "config/db.config.ts", // feature:db
            ],
            listEntries: () => [
              ...(assetsConfig.js?.bundles ?? []).map((bundle) => bundle.entry),
              ...(assetsConfig.js?.serviceWorker === undefined ? [] : [assetsConfig.js.serviceWorker.entry]),
            ],
          }),
          createTestImportsStep({ root, sources: ["tests"] }),
          createConstantCasingStep({ root, sources: ["src", "config", "tests", "scripts", "playwright.config.ts"] }),
          createFakeNamesStep({ root, sources: ["tests"] }),
        ],
        // `TESTING.md` §6e has an app merge this in itself: the preset's browser row is Chromium's alone.
        scheduled: [createCrossEngineStep()],
      },
    ),
    // No `decisionsDir`: this app owns no governing prose, and naming a directory that does not exist
    // is itself a failure here. `CLAUDE.md` and the front page are what the check reads by default.
    createWardenAppSteps({ root, packageName: pkg.name }),
  ),
});
