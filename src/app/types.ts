import type { Forge, MiddlewareCsrfPolicy } from "@y-core/forge/app";
import type { AuthBackChannelBinding } from "@y-core/forge/auth/relying"; /* feature:auth */
import type { AppContext as ForgeAppContext } from "@y-core/forge/context";
import type { LogChannel } from "@y-core/forge/logging";
import type { SecurityHeadersOptions } from "@y-core/forge/security";
import type { NavContribution, NavState, PrimaryNav } from "@y-core/forge/ui/chrome";
import type { v } from "@y-core/forge/validation";

import type { Mailer } from "../email/services/mail"; /* feature:email */
import type { AppConfigSchema } from "./config";
import type { Env } from "./env.schema";

export type AppConfig = v.InferOutput<typeof AppConfigSchema>;

export type AppPrimaryNav = PrimaryNav<ForgeAppContext<AppEnv>, NavState>;

export type AppNavContribution<K extends string> = NavContribution<K, ForgeAppContext<AppEnv>, NavState>;

export interface RenderContext {
  baseUrl?: string | undefined;
  nonce: string;
  nav: NavState;
}

/** `unboundPaths` take a token bound to no session; `exclude` paths neither mint nor verify one. */
export type AppCsrfScope = Pick<MiddlewareCsrfPolicy, "unboundPaths" | "exclude">;

type RpcBindingList = [
  // `forge cf gen env` types each RPC binding as a bare `Fetcher`. A list, not an interface, so a copy that drops every slice still lints.
  ["AUTH", AuthBackChannelBinding], // feature:auth
];

type AppRpcBindings = { [Binding in RpcBindingList[number] as Binding[0]]: Binding[1] };

export type AppEnv = Omit<Env, keyof AppRpcBindings> & AppRpcBindings;

export type AppLogChannels = (env: AppEnv) => LogChannel[];

export interface DevWiring {
  csp: Partial<SecurityHeadersOptions>;
  mail?: Mailer | undefined; // feature:email
  /** Runs ahead of the asset catch-all. */
  mount?: ((app: Forge<AppEnv>) => void) | undefined;
  nav?: AppNavContribution<string> | undefined;
}
