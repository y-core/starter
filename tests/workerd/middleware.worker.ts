/** A fixture route carrying forge's form pipeline on the production app, under its chain's CSRF policy, so its coverage survives every profile. */
import { issueCsrfToken } from "@y-core/forge/form";
import { createController, createMiddleware, get, post, route } from "@y-core/forge/router";
import { createOriginProtection, requireFormContentType } from "@y-core/forge/security";
import { createFormText, v } from "@y-core/forge/validation";

import { originPolicy, securityHeaders } from "../../src/app/config";
import { defineAction } from "../../src/app/handlers";
import type { AppEnv } from "../../src/app/types";
import { createWorker, createWorkerModule } from "../../src/worker";

const pipelineRouteMap = route({ token: get("/fixture/pipeline"), submit: post("/fixture/pipeline") });

const fixtureApp = createWorker(securityHeaders);

fixtureApp.map(
  pipelineRouteMap,
  createController(pipelineRouteMap, {
    actions: {
      token: async (context) => new Response(await issueCsrfToken(context, pipelineRouteMap.submit.href())),
      submit: {
        middleware: createMiddleware(requireFormContentType(), createOriginProtection<AppEnv>(originPolicy)),
        handler: defineAction(pipelineRouteMap.submit, { schema: v.strictObject({ message: createFormText() }), handle: () => new Response("ok") }),
      },
    },
  }),
);

export default createWorkerModule(fixtureApp);
