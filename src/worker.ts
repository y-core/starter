import { assets } from "@assets";
import { applyAssets, createApp, createContributionSlots, createErrorPage, createHealthChecks } from "@y-core/forge/app";
import type { MiddlewareContribution } from "@y-core/forge/app";
import { createConsoleChannel, createKvLogChannel } from "@y-core/forge/logging";
import { createLogger } from "@y-core/forge/logging"; // feature:auth
import { mergeSecurityHeaders } from "@y-core/forge/security";
import type { SecurityHeadersOptions } from "@y-core/forge/security";
import { createPrimaryNav } from "@y-core/forge/ui/chrome";

import { devWiring } from "#app/relax";

import { configStore, resolveCsrfRing, securityHeaders } from "./app/config";
import { registerMiddleware } from "./app/middleware";
import type { AppCsrfScope, AppEnv, AppLogChannels, AppPrimaryNav } from "./app/types";
// feature:auth:begin
import { createAuthKit } from "./auth/app/auth";
import { createAuthMiddleware } from "./auth/app/middleware";
import { createAuthRefusalPages } from "./auth/controllers/refusal";
import { createAuthAccountNav, registerAuth } from "./auth/router";
// feature:auth:end
import { contactCsrf, createContactMiddleware } from "./contact/app/middleware"; /* feature:contact */
import { contactHome, contactNav, registerContact } from "./contact/router"; /* feature:contact */
import type { HomeContribution } from "./controllers/home";
import { notFoundController } from "./controllers/not-found";
import { createAppShell } from "./controllers/shell";
import { databaseHealth } from "./db/app/db"; /* feature:db */
import { createDatabaseMiddleware } from "./db/app/middleware"; /* feature:db */
import { createRateLimitMiddleware } from "./rate-limit/app/middleware"; /* feature:rate-limit */
import { registerRoutes } from "./router";
import { routes } from "./routes";
import { createShowcaseMiddleware, showcaseCsrf } from "./showcase/app/middleware"; /* feature:showcase */
import { registerShowcase, showcaseNav } from "./showcase/router"; /* feature:showcase */

const productionChannels: AppLogChannels = (env) =>
  env.LOGS_KV ? [createConsoleChannel(), createKvLogChannel(env.LOGS_KV)] : [createConsoleChannel()];

// `env` is the first request's: a slice whose wiring reads a var at registration is built once per isolate from it.
/** Builds the Forge app against the given CSP, widened by whatever `#app/relax` resolves to, logging to `logChannels`. */
export function createWorker(security: SecurityHeadersOptions, env: AppEnv, logChannels: AppLogChannels = productionChannels) {
  const wiring = devWiring();
  const auth = createAuthKit(env); /* feature:auth */
  const primaryNav: AppPrimaryNav = createPrimaryNav([
    showcaseNav, // feature:showcase
    contactNav, // feature:contact
    createAuthAccountNav(auth), // feature:auth
    ...(wiring.nav === undefined ? [] : [wiring.nav]),
  ]);
  const slots = createContributionSlots<{ home: HomeContribution }>([
    contactHome, // feature:contact
  ]);
  const health = createHealthChecks<AppEnv>([
    {
      // Resolving the `APP_KEY` ring proves both slots are set, distinct and importable, which every form post needs.
      csrf: async (c) => {
        await resolveCsrfRing(c.env);
        return true;
      },
    },
    databaseHealth, // feature:db
  ]);
  const app = createApp<AppEnv>({
    config: configStore,
    shell: createAppShell(primaryNav),
    notFound: notFoundController,
    onError: createErrorPage<AppEnv>({ stylesheetHref: assets.path("css/main.css"), homeHref: routes.home.href() }),
  });
  const middleware: MiddlewareContribution<AppEnv>[] = [];
  middleware.push(createDatabaseMiddleware()); /* feature:db */
  middleware.push(createRateLimitMiddleware()); /* feature:rate-limit */
  middleware.push(createShowcaseMiddleware()); /* feature:showcase */
  middleware.push(createContactMiddleware()); /* feature:contact */
  middleware.push(createAuthMiddleware(auth, createAuthRefusalPages(auth.accountUrl))); /* feature:auth */
  const csrfScopes: AppCsrfScope[] = [
    showcaseCsrf, // feature:showcase
    contactCsrf, // feature:contact
  ];
  registerMiddleware(app, mergeSecurityHeaders(security, wiring.csp), logChannels, middleware, csrfScopes);
  registerRoutes(app, slots, health);
  registerShowcase(app); /* feature:showcase */
  registerContact(app, wiring.mail); /* feature:contact */
  registerAuth(app, auth); /* feature:auth */
  wiring.mount?.(app);
  applyAssets(app);
  return app;
}

/** Wraps an app builder as the module a Wrangler entry point exports, building the app once per isolate from the first request's env. */
export function createWorkerModule(build: (env: AppEnv) => ReturnType<typeof createWorker>) {
  let forge: ReturnType<typeof createWorker> | undefined;
  return {
    fetch: (request: Request, env: AppEnv, ctx: ExecutionContext) => {
      forge ??= build(env);
      return forge.fetch(request, env, ctx);
    },
  };
}
// feature:auth:begin

/** The worker module's `scheduled` handler, pulling the auth host's account deletions and logging to `logChannels`. */
export function createScheduled(logChannels: AppLogChannels = productionChannels) {
  // The cron is a second entry point, not a route, so `scheduled` has nowhere else to live.
  return async (_event: ScheduledController, env: AppEnv, _ctx: ExecutionContext): Promise<void> => {
    const logger = createLogger("auth", { channels: logChannels(env), minLevel: "info" });
    try {
      const report = await createAuthKit(env, logger).scheduled(env);
      if (report.status === "failed") throw new Error(`auth deletion pull failed at ${report.failedAt ?? "an unknown stage"}`);
    } finally {
      await logger.flush();
    }
  };
}
// feature:auth:end

const workerModule: ExportedHandler<AppEnv> = createWorkerModule((env) => createWorker(securityHeaders, env));
workerModule.scheduled = createScheduled(); // feature:auth

export default workerModule;
