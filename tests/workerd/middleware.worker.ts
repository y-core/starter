/** A fixture route carrying forge's form pipeline on the production app, so its coverage survives every profile. */
import { csrfProtection } from "@y-core/forge/form";
import { createController, createMiddleware, post, route } from "@y-core/forge/router";
import { originProtection, requireFormContentType } from "@y-core/forge/security";
import { formText, v } from "@y-core/forge/validation";

import { originPolicy, resolveCsrfRing, securityHeaders } from "../../src/app/config";
import { defineAction } from "../../src/app/handlers";
import type { AppEnv } from "../../src/app/types";
import { createWorker, createWorkerModule } from "../../src/worker";

const pipelineRouteMap = route({ submit: post("/fixture/pipeline") });

const fixtureApp = createWorker(securityHeaders);

fixtureApp.map(
  pipelineRouteMap,
  createController(pipelineRouteMap, {
    actions: {
      submit: {
        middleware: createMiddleware(
          requireFormContentType(),
          originProtection<AppEnv>(originPolicy),
          csrfProtection({ ring: resolveCsrfRing, subject: false }),
        ),
        handler: defineAction(pipelineRouteMap.submit, { schema: v.strictObject({ message: formText() }), handle: () => new Response("ok") }),
      },
    },
  }),
);

export default createWorkerModule(fixtureApp);
