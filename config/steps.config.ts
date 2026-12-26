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
  ["src/app/relax.dev.ts", "the dev wiring, which mounts the email slice's dev mailer and mailbox"], // feature:email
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
        // Not the default `process.cwd()`, so every row addresses this repository whatever directory the gate starts in.
        root,
        sources: ["src/", "tests/", "config/", "scripts/", "playwright.config.ts"],
        // `tests/workerd/` and `tests/browser/` start real processes, so the `scheduled` tier runs them instead.
        testSets: [
          { label: "test:unit", sources: ["tests/unit/"] },
          { label: "test:seam", sources: ["tests/seam/"] },
        ],
        assetConfig: "config/assets.config.ts",
        workerConfig: "wrangler.jsonc",
        // Demands the values that keep this Worker off the public internet; a fork opening a public route relaxes it in the same commit.
        exposure: { require: "unroutable" },
        // The esbuild entry is the only client module the Worker's tree may name.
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
        markdown: MARKDOWN,
        // No `jsx`: the row demands a per-file pragma pair, duplicating the `jsxImportSource` that `tsconfig.json` states once.
      }),
      {
        static: [
          createCommentBudgetStep({
            root,
            sources: ["src", "config", "tests", "scripts", "playwright.config.ts", ".types/forge.d.ts"],
            coverTracked: true,
          }),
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
            // Forge's commands load these by a default path; none past the first two is on a public subpath.
            appModules: [
              DEFAULT_STEPS_CONFIG,
              DEFAULT_FEATURE_MANIFEST,
              "config/env.config.ts",
              "config/detector-excludes.config.ts",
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
    // No `decisionsDir`: this app owns no governing prose, and naming a directory that does not exist is itself a failure.
    createWardenAppSteps({ root, packageName: pkg.name }),
  ),
});
