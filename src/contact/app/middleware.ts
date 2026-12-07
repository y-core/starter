import { refuseAsFragment } from "@y-core/forge/app";
import type { MiddlewareContribution } from "@y-core/forge/app";
import { getAppContext } from "@y-core/forge/context";
import type { Middleware } from "@y-core/forge/context";
import { isHxRequest, renderError } from "@y-core/forge/render/htmx";
import { createMethodFilter } from "@y-core/forge/router";
import { isSafeMethod, requireFormContentType } from "@y-core/forge/security";

import { originPolicy } from "../../app/config";
import type { AppCsrfScope, AppEnv } from "../../app/types";
import { rateLimitPolicy } from "../../rate-limit/mod";
import { contactRouteMap } from "../routes";

const REFUSAL_MESSAGES = {
  limited: "Too many messages from here. Please wait a moment and try again.",
  unavailable: "Something went wrong. Please try again or contact us directly.",
  refused: "We could not accept this message. Please reload the page and try again.",
} as const;

/** Refuses a mutation that did not come from htmx, whose fragment responses are unusable to any other client. */
export const htmxOnlyGuard: Middleware = (context, next) => {
  const c = getAppContext<AppEnv>(context);
  return isSafeMethod(c.method) || isHxRequest(c) ? next() : new Response("Forbidden", { status: 403 });
};

/** Answers an origin, rate-limit or CSRF refusal of the enquiry in the form's own result panel. */
const refuseIntoForm = refuseAsFragment<AppEnv>({
  target: "#contact-result",
  render: (_c, refusal) => {
    const kind = refusal.status === 429 ? "limited" : refusal.status === 503 ? "unavailable" : "refused";
    const message = REFUSAL_MESSAGES[kind];
    return { message, panel: renderError(message) };
  },
});

// Nothing posted here comes from a session holder, so its token binds no subject.
/** The submit route's place in the app's CSRF policy. */
export const contactCsrf: AppCsrfScope = { unboundPaths: [contactRouteMap.submit.href()] };

/** The contact slice's part of the global chain: the submit route's shape, origin and rate-limit guards. */
export function createContactMiddleware(): MiddlewareContribution<AppEnv> {
  return {
    guards: [
      {
        paths: [contactRouteMap.submit.href()],
        shape: [createMethodFilter("POST", requireFormContentType()), createMethodFilter("POST", htmxOnlyGuard)],
        origin: originPolicy,
        rateLimit: { ...rateLimitPolicy, methods: ["POST"] },
        onRefuse: refuseIntoForm,
      },
    ],
  };
}
