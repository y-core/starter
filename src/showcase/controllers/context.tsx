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

/** The context page, behind its own stamp and request logger, logging one record and showing what the handler read from the context. */
export function createContextController() {
  return {
    middleware: createMiddleware(stampContext, contextRequestLogger),
    handler: definePage(showcaseRouteMap.context, {
      cache: "no-store",
      loader: (c) => {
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
