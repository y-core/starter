import { defineConfig } from "@playwright/test";
import { chromiumProject, crossEngineProjects, playwrightServers, runsOnlyWorkerd, workerdProject } from "@y-core/forge/tooling/playwright";

const { maxClients, compat } = playwrightServers(process.env);

const PORT = 8788;
const LOOPBACK = `https://127.0.0.1:${PORT}`;
const BROWSER_STATE = ".wrangler/browser-state";
const ORIGIN_SPEC = "origin.browser.ts";

const SITE_USE = { baseURL: LOOPBACK, ignoreHTTPSErrors: true, serviceWorkers: "block" as const };

const AFTER_ORIGIN = { testIgnore: ORIGIN_SPEC, dependencies: ["origin"] };

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.browser.ts",
  fullyParallel: true,
  // A worker past the server's client limit queues at connect rather than running.
  workers: maxClients,
  reporter: "list",
  projects: [
    { ...chromiumProject(SITE_USE, { testMatch: ORIGIN_SPEC }), name: "origin" },
    chromiumProject(SITE_USE, AFTER_ORIGIN),
    ...crossEngineProjects(compat, SITE_USE, AFTER_ORIGIN),
    workerdProject({ testDir: "./tests/workerd" }),
  ],
  // Each workerd spec serves its own Worker through `serveWorker`, so a run of that project alone has no use for the shared dev server.
  ...(runsOnlyWorkerd(process.argv)
    ? {}
    : {
        webServer: {
          // Miniflare persists the rate limiter's window across restarts, so a reused state directory spends a spec's rate-limit budget.
          command: `rm -rf ${BROWSER_STATE} && bun run build:assets && forge cf dev -- --env dev --port ${PORT} --ip 127.0.0.1 --var SITE_ORIGIN:${LOOPBACK} --persist-to ${BROWSER_STATE} --show-interactive-dev-session=false`,
          stdout: "pipe",
          // A TCP probe, not `url`: playwright's readiness fetch ignores `NO_PROXY` and would go to the egress proxy.
          port: PORT,
          // `build:assets` runs Tailwind at boot, so a reused server serves the CSS the source had when it started.
          reuseExistingServer: false,
          timeout: 120_000,
        },
      }),
});
