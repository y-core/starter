/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { ActionTurnstileOptions } from "@y-core/forge/app";
import { TURNSTILE_FIELD_DEFAULT } from "@y-core/forge/form";
import { createFragmentResponse } from "@y-core/forge/http";
import { renderToString } from "@y-core/forge/render/jsx";
import type { RouteParams } from "@y-core/forge/router";
import { v } from "@y-core/forge/validation";

import { defineAction } from "../../app/handlers";
import type { AppConfig, AppEnv } from "../../app/types";
import { TURNSTILE_VERIFY_ACTION } from "../model/turnstile";
import type { TurnstileVerdict } from "../model/types";
import { showcaseRouteMap } from "../routes";
import { TurnstileVerdictFragment } from "../views/turnstile-demo";

// The token is declared as well as dropped: a configured pipeline strips it before validation, and
// an unconfigured one hands it to this schema, where a strict object would refuse the whole post.
/** The playground form's fields, as a configured and an unconfigured action present them. */
const TURNSTILE_VERIFY_SCHEMA = v.strictObject({ email: v.optional(v.string()), [TURNSTILE_FIELD_DEFAULT]: v.optional(v.string()) });

async function renderTurnstileVerdict(verdict: TurnstileVerdict): Promise<Response> {
  const body = await renderToString(<TurnstileVerdictFragment verdict={verdict} />);
  return createFragmentResponse(body, verdict.kind === "rejected" ? 422 : 200);
}

/** The Turnstile playground's verify action, which reports its verdict and calls siteverify only when given a secret. */
export function createTurnstileVerifyController(
  secretKey?: ActionTurnstileOptions<AppEnv, RouteParams<typeof showcaseRouteMap.api.turnstileVerify>, AppConfig>["secretKey"],
) {
  return defineAction(showcaseRouteMap.api.turnstileVerify, {
    schema: TURNSTILE_VERIFY_SCHEMA,
    ...(secretKey === undefined ? {} : { turnstile: { action: TURNSTILE_VERIFY_ACTION, secretKey } }),
    // The one place a showcase departs from a real route: an app answers every guard the same way,
    // so a bot cannot read off which one spoke. Naming it is the whole point of this page.
    onBotDetected: (rejection) => renderTurnstileVerdict({ kind: "rejected", guard: "turnstile", reason: rejection.reason }),
    handle: () => renderTurnstileVerdict(secretKey === undefined ? { kind: "unconfigured" } : { kind: "verified" }),
  });
}
