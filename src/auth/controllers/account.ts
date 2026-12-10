import type { RequestContext } from "@y-core/forge/context";
import { getAppContext } from "@y-core/forge/context";

import { configStore } from "../../app/config";
import type { AppEnv } from "../../app/types";

const ISSUER_ACCOUNT_PATH = "/account";

/** Sends the visitor to their account page on the auth host, whose origin is a var the navbar's static hrefs cannot carry. */
export function accountController(context: RequestContext): Response {
  const { issuer } = configStore.get(getAppContext<AppEnv>(context).env).auth;
  return Response.redirect(new URL(ISSUER_ACCOUNT_PATH, issuer).href, 302);
}
