/* dead-code-allow: unreachable-file — `tests/workerd/middleware.workerd.ts` serves it by path, as `serveWorker`'s `entry` */
import { createWorkerModule } from "@y-core/forge/app";
import { issueCsrfToken } from "@y-core/forge/form";
import { createController, createMiddleware, get, post, route } from "@y-core/forge/router";
import { createOriginProtection, requireFormContentType } from "@y-core/forge/security";
import { createFormText, v } from "@y-core/forge/validation";

import { originPolicy, securityHeaders } from "../../src/app/config";
import { defineAction } from "../../src/app/handlers";
import type { AppEnv } from "../../src/app/types";
import { createWorker } from "../../src/worker";

const pipelineRouteMap = route({ token: get("/fixture/pipeline"), submit: post("/fixture/pipeline") });

function buildFixtureApp(env: AppEnv) {
  const fixtureApp = createWorker(securityHeaders, env);
  const controller = createController(pipelineRouteMap, {
    actions: {
      token: async (context) => new Response(await issueCsrfToken(context, pipelineRouteMap.submit.href())),
      submit: {
        middleware: createMiddleware(requireFormContentType(), createOriginProtection<AppEnv>(originPolicy)),
        handler: defineAction(pipelineRouteMap.submit, { schema: v.strictObject({ message: createFormText() }), handle: () => new Response("ok") }),
      },
    },
  });
  fixtureApp.map(pipelineRouteMap, controller);
  return fixtureApp;
}

// warden-allow code-rules-named-exports — a fixture Worker's entry, which the runtime reads by its default export
export default createWorkerModule(buildFixtureApp);
