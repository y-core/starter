/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { renderShell } from "@y-core/forge/app";
import { matchedRoutePattern } from "@y-core/forge/context";
import { requestLog } from "@y-core/forge/logging";
import { createMiddleware } from "@y-core/forge/router";

import { definePage } from "../../app/handlers";
import { contextRecordsCtx, contextRequestLogger, contextStampCtx, stampContext } from "../app/middleware";
import { showcaseRouteMap } from "../routes";
import { ContextDemo } from "../views/context-demo";

const DEMO_EMAIL = "ada@example.com";

export function createContextController() {
  return {
    middleware: createMiddleware(stampContext, contextRequestLogger),
    handler: definePage(showcaseRouteMap.context, {
      cache: "no-store",
      loader: (c) => {
        // warden-allow apps-boundaries-log-pii — a fixed demo address, logged to show the redaction mask it
        requestLog.get(c).info("Context page rendered", { email: DEMO_EMAIL, sample: c.params.sample ?? null });
        return {
          pattern: matchedRoutePattern.get(c),
          sample: c.params.sample,
          stamp: contextStampCtx.get(c),
          records: [...contextRecordsCtx.get(c)],
        };
      },
      view: (c, _config, state) =>
        renderShell(c, <ContextDemo reading={state.data} />, {
          mount: "showcase",
          page: "context",
          meta: { title: "Context & logging", robots: "noindex" },
        }),
    }),
  };
}
