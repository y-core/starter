/** The features a copy of this repository may leave out: each one's directories, and the files holding its marked lines. */

import { defineFeatures } from "@y-core/forge/tooling/curate";

export default defineFeatures({
  features: {
    // feature:showcase:begin
    showcase: {
      directories: ["src/showcase/", "tests/unit/showcase/", "tests/seam/showcase/", "tests/browser/showcase/", "tests/workerd/showcase/"],
      seams: [
        "src/worker.ts",
        "src/app/config.ts",
        "src/client/main.ts",
        "config/assets.config.ts",
        "config/db.config.ts",
        "config/db/schema.sql",
        "config/site.config.ts",
        "config/steps.config.ts",
        "wrangler.jsonc",
        ".oxlintrc.json",
        "src/app/secrets.ts",
        "src/app/secrets.fixtures.ts",
        "tests/env.ts",
        "tests/unit/site.config.test.ts",
        "tests/seam/layout.test.ts",
        "CLAUDE.md",
      ],
      requires: ["turnstile", "db"],
    },
    // feature:showcase:end
    // feature:contact:begin
    contact: {
      directories: ["src/contact/", "tests/unit/contact/", "tests/seam/contact/", "tests/browser/contact/", "tests/workerd/contact/"],
      seams: [
        "src/worker.ts",
        "src/client/main.ts",
        "config/assets.config.ts",
        "config/site.config.ts",
        "config/steps.config.ts",
        "tests/unit/site.config.test.ts",
        "CLAUDE.md",
      ],
      requires: ["email", "turnstile", "rate-limit"],
    },
    // feature:contact:end
    // feature:email:begin
    email: {
      directories: ["src/email/", "tests/unit/email/"],
      seams: [
        "src/app/config.ts",
        "config/steps.config.ts",
        "wrangler.jsonc",
        "src/app/secrets.ts",
        "src/app/secrets.fixtures.ts",
        "tests/env.ts",
        "CLAUDE.md",
      ],
    },
    // feature:email:end
    // feature:turnstile:begin
    turnstile: {
      directories: ["tests/seam/turnstile/"],
      seams: ["src/app/config.ts", "wrangler.jsonc", "src/app/secrets.ts", "src/app/secrets.fixtures.ts", "tests/env.ts", "README.md", "CLAUDE.md"],
    },
    // feature:turnstile:end
    // feature:auth:begin
    auth: {
      directories: ["src/auth/", "tests/unit/auth/", "tests/seam/auth/", "tests/workerd/auth/"],
      seams: [
        "src/worker.ts",
        "src/app/relax.dev.ts",
        "src/app/config.ts",
        "src/app/types.ts",
        "src/client/main.ts",
        "config/db.config.ts",
        "config/site.config.ts",
        "config/steps.config.ts",
        "wrangler.jsonc",
        "src/app/secrets.ts",
        "src/app/secrets.fixtures.ts",
        "tests/env.ts",
        "tests/unit/site.config.test.ts",
        "tests/unit/relax.dev.test.ts",
        "tests/workerd/dev.workerd.ts",
        "README.md",
        "CLAUDE.md",
      ],
      requires: ["db", "rate-limit", "turnstile"],
    },
    // feature:auth:end
    // feature:db:begin
    db: {
      directories: ["src/db/", "config/db/", "tests/seam/db/"],
      files: ["config/db.config.ts"],
      scripts: ["db:backup", "db:compose", "db:lint", "db:migrate", "db:reset", "db:restore", "db:schema:check", "db:seed", "db:status"],
      seams: [
        "src/worker.ts",
        "src/app/config.ts",
        "config/steps.config.ts",
        "wrangler.jsonc",
        "tests/env.ts",
        "tests/seam/bindings.ts",
        "README.md",
        "CLAUDE.md",
      ],
      regenerate: { remove: ["config/db/migrations/", "config/db/schema.snapshot.json"], run: ["forge", "db", "migrate", "compose"] },
    },
    // feature:db:end
    // feature:rate-limit:begin
    "rate-limit": {
      directories: ["src/rate-limit/", "tests/seam/rate-limit/"],
      seams: ["src/worker.ts", "config/steps.config.ts", "wrangler.jsonc", "CLAUDE.md"],
    },
    // feature:rate-limit:end
  },
  // A dropped feature's marked bindings leave `wrangler.jsonc`, and the env schema is derived from it.
  regenerate: { run: ["forge", "cf", "gen", "env"] },
});
