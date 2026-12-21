import { defineConfig } from "@playwright/test";
import type { PlaywrightTestConfig, Project } from "@playwright/test";
import {
  createChromiumProject,
  createCrossEngineProjects,
  readPlaywrightServers,
  readTestServer,
  isPlaywrightProbe,
  isProjectOnlyRun,
  isWorkerdOnlyRun,
  createWorkerdProject,
  enableLocalOrigins, // feature:auth
} from "@y-core/forge/tooling/playwright";
// feature:auth:begin

import { authForgeDir, authForgePresent } from "./config/auth-forge";
import { authOrigin, STARTER_ORIGIN } from "./tests/integration/auth/hosts";
// feature:auth:end

const { maxClients, compat } = readPlaywrightServers(process.env);

const { command, port, ...SERVED } = readTestServer();
const ORIGIN_SPEC = "origin.browser.ts";

const SITE_USE = { ...SERVED, serviceWorkers: "block" as const };

const TEST_SERVER = {
  stdout: "pipe" as const,
  // `build:assets` runs Tailwind at boot, so a reused server serves the CSS the source had when it started.
  reuseExistingServer: false,
  timeout: 120_000,
};

const INTEGRATION = "integration";
const integrationOnly = isProjectOnlyRun(process.argv, INTEGRATION);
// The gate's reachability probe takes the integration run too, since only it declares that run's setup and teardown.
const integrationRun = integrationOnly || isPlaywrightProbe(process.env);

/** The integration projects the slices add, and the servers and setup a run of that project alone starts. */
const integration: { projects: Project[]; run: Pick<PlaywrightTestConfig, "globalSetup" | "globalTeardown" | "webServer"> } = {
  projects: [],
  run: {},
};

// feature:auth:begin
// Each repository serves itself through the forge it pins, on the origin the suite names.
function serveOn(origin: string, root?: string): string {
  return `bun run build:assets && ${readTestServer(root).command} --origin ${origin} --port ${new URL(origin).port}`;
}

// auth-forge first: starter's `AUTH` binding finds it over wrangler's dev registry, and two wranglers booting at once collide.
const local = enableLocalOrigins(
  process.env,
  integrationOnly && authForgePresent
    ? [
        { origin: authOrigin, command: serveOn(authOrigin, authForgeDir), cwd: authForgeDir },
        { origin: STARTER_ORIGIN, command: serveOn(STARTER_ORIGIN) },
      ]
    : [],
  // A run's own dev registry, so a killed run's `auth-forge-test` entry cannot capture starter's `AUTH`.
  { registry: true },
);
// `fullyParallel: false`: `auth.integration.ts` says why its cases run in order.
integration.projects.push({
  ...createChromiumProject(
    { baseURL: STARTER_ORIGIN, ignoreHTTPSErrors: true, serviceWorkers: "block", connectOptions: local.connectOptions },
    // An account signing in again waits out the TOTP step its last sign-in spent, up to 30s.
    { testDir: "./tests/integration/auth", testMatch: "**/*.integration.ts", fullyParallel: false, timeout: 90_000 },
  ),
  name: INTEGRATION,
});
integration.run = {
  // Runs after `webServer` starts, so it provisions the state each server just cleared.
  globalSetup: "./tests/integration/auth/global.setup.ts",
  globalTeardown: "./tests/integration/auth/global.teardown.ts",
  // Each a TCP probe on its origin's port.
  // Each server's log lines carry its own prefix, so a reader can tell auth-forge's from starter's.
  webServer: local.webServer.map((server) => ({
    ...server,
    ...TEST_SERVER,
    name: server.port === Number(new URL(authOrigin).port) ? "auth-forge" : "starter",
  })),
};
// feature:auth:end
const AFTER_ORIGIN = { testIgnore: ORIGIN_SPEC, dependencies: ["origin"] };

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.browser.ts",
  fullyParallel: true,
  // A worker past the server's client limit queues at connect rather than running.
  workers: maxClients,
  reporter: "list",
  projects: [
    { ...createChromiumProject(SITE_USE, { testMatch: ORIGIN_SPEC }), name: "origin" },
    createChromiumProject(SITE_USE, AFTER_ORIGIN),
    ...createCrossEngineProjects(compat, SITE_USE, AFTER_ORIGIN),
    createWorkerdProject({ testDir: "./tests/workerd" }),
    // Always registered: a worker process re-reads this config without the runner's `--project`, so it must find the project.
    ...integration.projects,
  ],
  // Each workerd spec serves its own Worker through `serveWorker`, so a run of that project alone has no use for the shared dev server; an
  // integration run starts what its slices name instead.
  ...(isWorkerdOnlyRun(process.argv)
    ? {}
    : integrationRun
      ? integration.run
      : {
          webServer: {
            command: `bun run build:assets && ${command}`,
            // A TCP probe, not `url`: playwright's readiness fetch ignores `NO_PROXY` and would go to the egress proxy.
            port,
            ...TEST_SERVER,
          },
        }),
});
