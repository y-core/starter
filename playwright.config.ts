import { defineConfig, devices } from "@playwright/test";

if (!process.env.PW_TEST_CONNECT_WS_ENDPOINT) {
  throw new Error("PW_TEST_CONNECT_WS_ENDPOINT is unset; set it to the Playwright container's ws:// URL");
}
const maxClients = Number(process.env.PLAYWRIGHT_SERVER_MAX_CLIENTS);
if (!Number.isInteger(maxClients) || maxClients < 1) {
  throw new Error("PLAYWRIGHT_SERVER_MAX_CLIENTS must be the Playwright container's --max-clients, a positive integer");
}

const PORT = 8788;
const LOOPBACK = `https://127.0.0.1:${PORT}`;
const BROWSER_STATE = ".wrangler/browser-state";
const ORIGIN_SPEC = "origin.browser.ts";

// Firefox and WebKit run on devctl's `playwright-compat` server, and only `verify:scheduled` asks for them; a project's
// `connectOptions` replaces Playwright's own connection whole, so it restates `exposeNetwork` and `headers`.
const COMPAT_ENDPOINT = process.env.PLAYWRIGHT_COMPAT_WS_ENDPOINT;
const EXPOSE_NETWORK = process.env.PW_TEST_CONNECT_EXPOSE_NETWORK;
const CONNECT_HEADERS = process.env.PW_TEST_CONNECT_HEADERS;
const COMPAT = COMPAT_ENDPOINT
  ? {
      wsEndpoint: COMPAT_ENDPOINT,
      ...(EXPOSE_NETWORK ? { exposeNetwork: EXPOSE_NETWORK } : {}),
      ...(CONNECT_HEADERS ? { headers: JSON.parse(CONNECT_HEADERS) } : {}),
    }
  : undefined;

const SITE_USE = { baseURL: LOOPBACK, ignoreHTTPSErrors: true, serviceWorkers: "block" as const };

// Never the default headless shell: a separate build that resolves no CSS anchor positioning, so a run against it tests a browser no reader has.
const CHROMIUM_USE = { ...devices["Desktop Chrome"], channel: "chromium", ...SITE_USE };

const SELECTED_PROJECTS = process.argv.filter((arg) => arg.startsWith("--project=")).map((arg) => arg.slice("--project=".length));
const WORKERD_ONLY = SELECTED_PROJECTS.length > 0 && SELECTED_PROJECTS.every((name) => name === "workerd");

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.browser.ts",
  fullyParallel: true,
  // A worker past the server's client limit queues at connect rather than running.
  workers: maxClients,
  reporter: "list",
  projects: [
    { name: "origin", testMatch: ORIGIN_SPEC, use: CHROMIUM_USE },
    { name: "chromium", testIgnore: ORIGIN_SPEC, dependencies: ["origin"], use: CHROMIUM_USE },
    ...(COMPAT
      ? [
          {
            name: "firefox",
            testIgnore: ORIGIN_SPEC,
            dependencies: ["origin"],
            use: { ...devices["Desktop Firefox"], ...SITE_USE, connectOptions: COMPAT },
          },
          {
            name: "webkit",
            testIgnore: ORIGIN_SPEC,
            dependencies: ["origin"],
            use: { ...devices["Desktop Safari"], ...SITE_USE, connectOptions: COMPAT },
          },
        ]
      : []),
    { name: "workerd", testDir: "./tests/workerd", testMatch: "**/*.workerd.ts", fullyParallel: false },
  ],
  // Each workerd spec serves its own Worker through `serveWorker`, so a run of that project alone has no use for the shared dev server.
  ...(WORKERD_ONLY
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
