import { assets } from "@assets";
import { applyAssets, createApp, createContributionSlots, createErrorPage, createHealthChecks } from "@y-core/forge/app";
import type { MiddlewareContribution } from "@y-core/forge/app";
import { createConsoleChannel, createKvLogChannel } from "@y-core/forge/logging";
import { mergeSecurityHeaders } from "@y-core/forge/security";
import type { SecurityHeadersOptions } from "@y-core/forge/security";
import { createPrimaryNav } from "@y-core/forge/ui/chrome";

import { devWiring } from "#app/relax";

import { configStore, resolveCsrfRing, securityHeaders } from "./app/config";
import { registerMiddleware } from "./app/middleware";
import type { AppCsrfScope, AppEnv, AppLogChannels, AppPrimaryNav } from "./app/types";
// feature:auth:begin
import {
  adminForbiddenController,
  authAccountNav,
  authGuardedRoutes,
  createAuthApproval,
  createAuthMiddleware,
  createConsoleNotifier,
  purgeAuthStores,
  purgeStaleTotpStores,
  registerAuth,
} from "./auth/mod";
// feature:auth:end
import { contactCsrf, contactHome, contactNav, createContactMiddleware, registerContact } from "./contact/mod"; /* feature:contact */
import type { HomeContribution } from "./controllers/home";
import { notFoundController } from "./controllers/not-found";
import { createAppShell } from "./controllers/shell";
import { createDatabaseMiddleware, databaseHealth } from "./db/mod"; /* feature:db */
import { createRateLimitMiddleware } from "./rate-limit/mod"; /* feature:rate-limit */
import { registerRoutes } from "./router";
import { routes } from "./routes";
import { createShowcaseMiddleware, registerShowcase, showcaseCsrf, showcaseNav } from "./showcase/mod"; /* feature:showcase */

const productionChannels: AppLogChannels = (env) =>
  env.LOGS_KV ? [createConsoleChannel(), createKvLogChannel(env.LOGS_KV)] : [createConsoleChannel()];

/** Builds the Forge app against the given CSP, widened by whatever `#app/relax` resolves to, logging to `logChannels`. */
export function createWorker(security: SecurityHeadersOptions, logChannels: AppLogChannels = productionChannels) {
  const wiring = devWiring();
  const primaryNav: AppPrimaryNav = createPrimaryNav([
    showcaseNav, // feature:showcase
    contactNav, // feature:contact
    authAccountNav, // feature:auth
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
  const approval = createAuthApproval(authGuardedRoutes.approval); /* feature:auth */
  const middleware: MiddlewareContribution<AppEnv>[] = [];
  middleware.push(createDatabaseMiddleware()); /* feature:db */
  middleware.push(createRateLimitMiddleware()); /* feature:rate-limit */
  middleware.push(createShowcaseMiddleware()); /* feature:showcase */
  middleware.push(createContactMiddleware()); /* feature:contact */
  // feature:auth:begin
  const notifierFor = wiring.notifier ?? createConsoleNotifier;
  middleware.push(createAuthMiddleware(approval, adminForbiddenController, authGuardedRoutes, (env) => notifierFor(logChannels(env))));
  middleware.push(approval.contribution);
  // feature:auth:end
  const csrfScopes: AppCsrfScope[] = [
    showcaseCsrf, // feature:showcase
    contactCsrf, // feature:contact
  ];
  registerMiddleware(app, mergeSecurityHeaders(security, wiring.csp), logChannels, middleware, csrfScopes);
  registerRoutes(app, slots, health);
  registerShowcase(app); /* feature:showcase */
  registerContact(app); /* feature:contact */
  registerAuth(app, approval); /* feature:auth */
  wiring.mount?.(app);
  applyAssets(app);
  return app;
}

/** The production app, exported by name so tests can reach `app.request` without the module wrapper. */
export const app = createWorker(securityHeaders);

/** Wraps an app as the module a Wrangler entry point exports. */
export function createWorkerModule(forge: ReturnType<typeof createWorker>) {
  return {
    // A module object rather than the app itself: `fetch` is a method on the Forge instance, so it is
    // bound here.
    fetch: (request: Request, env: AppEnv, ctx: ExecutionContext) => forge.fetch(request, env, ctx),
  };
}
// feature:auth:begin

/** The worker module's `scheduled` handler, purging the auth stores and logging to `logChannels`. */
export function createScheduled(logChannels: AppLogChannels = productionChannels) {
  // The cron is a second entry point, not a route, so `scheduled` has nowhere else to live.
  return async (_event: ScheduledController, env: AppEnv, _ctx: ExecutionContext) => {
    await purgeAuthStores(env, logChannels(env));
    await purgeStaleTotpStores(env, logChannels(env));
  };
}
// feature:auth:end

const workerModule: ExportedHandler<AppEnv> = createWorkerModule(app);
workerModule.scheduled = createScheduled(); // feature:auth

export default workerModule;
