/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { serveLiveness } from "@y-core/forge/app";
import type { ContributionSlots, Forge, HealthChecks } from "@y-core/forge/app";
import { createController } from "@y-core/forge/router";

import { monitorAccess } from "./app/config";
import type { AppEnv } from "./app/types";
import { createHomeController } from "./controllers/home";
import type { HomeContribution } from "./controllers/home";
import { offlineController } from "./controllers/offline";
import { robotsController, sitemapController } from "./controllers/site";
import { routes } from "./routes";

export function registerRoutes(app: Forge<AppEnv>, slots: ContributionSlots<{ home: HomeContribution }>, health: HealthChecks<AppEnv>): void {
  app.map(
    routes,
    createController(routes, {
      actions: {
        health: serveLiveness,
        healthDeep: health.handler({ access: monitorAccess }),
        home: createHomeController(slots),
        offline: offlineController,
        robots: robotsController,
        sitemap: sitemapController,
      },
    }),
  );
}
