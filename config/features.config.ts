import { defineFeatures } from "@y-core/forge/tooling/curate";

export const features = defineFeatures({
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
        "config/site.config.ts",
        "config/steps.config.ts",
        "wrangler.jsonc",
        "src/app/secrets.ts",
        "src/app/secrets.fixtures.ts",
        "tests/env.ts",
        "tests/unit/site.config.test.ts",
        "tests/seam/layout.test.ts",
        "CLAUDE.md",
        "README.md",
        "tests/unit/secrets.test.ts",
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
        "src/app/types.ts",
        "src/app/relax.dev.ts",
        "tests/unit/relax.dev.test.ts",
        "tests/seam/worker.test.ts",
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
      directories: ["src/auth/", "tests/unit/auth/", "tests/seam/auth/", "tests/browser/auth/", "tests/workerd/auth/", "tests/integration/auth/"],
      files: ["config/auth-forge.ts"],
      scripts: ["test:integration"],
      seams: [
        "src/worker.ts",
        "playwright.config.ts",
        "scripts/dev.ts",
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
        "tests/seam/bindings.ts",
        "tests/workerd/companions.ts",
        "tests/unit/site.config.test.ts",
        "README.md",
        "CLAUDE.md",
      ],
      requires: ["db", "rate-limit"],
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
