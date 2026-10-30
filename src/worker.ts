import { applyAssets, createApp } from "@y-core/forge/app";
import { mergeSecurityHeaders, type SecurityHeadersOptions } from "@y-core/forge/security";

import { devWiring } from "#app/relax";

import { configStore, securityHeaders } from "./app/config";
import { type MiddlewareContribution, registerMiddleware } from "./app/middleware";
import { createPrimaryNav } from "./app/nav";
import { createAppShell } from "./app/shell";
import type { AppEnv } from "./app/types";
import { createAuthApproval, createAuthMiddleware, purgeAuthStores, registerAuth } from "./auth/mod"; /* feature:auth */
import { registerContact } from "./contact/mod"; /* feature:contact */
import { createHealthSlots } from "./controllers/health";
import { createHomeSlots } from "./controllers/home";
import { notFoundController } from "./controllers/not-found";
import { createDatabaseMiddleware, registerDatabase } from "./db/mod"; /* feature:db */
import { createRateLimitMiddleware } from "./rate-limit/mod"; /* feature:rate-limit */
import { registerRoutes } from "./router";
import { registerShowcase } from "./showcase/mod"; /* feature:showcase */
import { createUploadsMiddleware, registerUploads } from "./uploads/mod"; /* feature:uploads */

/** Builds the Forge app against the given CSP, widened by whatever `#app/relax` resolves to. */
export function createWorker(security: SecurityHeadersOptions) {
  const wiring = devWiring();
  const primaryNav = createPrimaryNav();
  const home = createHomeSlots();
  const health = createHealthSlots();
  const app = createApp<AppEnv>({ config: configStore, shell: createAppShell(primaryNav), notFound: notFoundController });
  const approval = createAuthApproval(); /* feature:auth */
  const middleware: MiddlewareContribution[] = [];
  middleware.push(createDatabaseMiddleware()); /* feature:db */
  middleware.push(createRateLimitMiddleware()); /* feature:rate-limit */
  middleware.push(createUploadsMiddleware()); /* feature:uploads */
  middleware.push(createAuthMiddleware(approval, wiring.notifier)); /* feature:auth */
  registerMiddleware(app, mergeSecurityHeaders(security, wiring.csp), middleware);
  registerRoutes(app, home, health);
  registerDatabase(health); /* feature:db */
  registerShowcase(app, primaryNav); /* feature:showcase */
  registerContact(app, primaryNav, home); /* feature:contact */
  registerUploads(app, primaryNav); /* feature:uploads */
  registerAuth(app, primaryNav, approval); /* feature:auth */
  wiring.mount?.(app, primaryNav);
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
    // feature:auth:begin
    // The cron is a second entry point, not a route, so `scheduled` has nowhere else to live.
    scheduled: async (_event: ScheduledController, env: AppEnv, _ctx: ExecutionContext) => {
      await purgeAuthStores(env);
    },
    // feature:auth:end
  };
}

export default createWorkerModule(app);
