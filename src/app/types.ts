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

/** This deployment's validated configuration, as every handler and guard reads it. @public */
export type AppConfig = v.InferOutput<typeof AppConfigSchema>;

/** This app's primary navbar, whose contributions resolve their viewer state against the request. @public */
export type AppPrimaryNav = PrimaryNav<ForgeAppContext<AppEnv>, NavState>;

/** One slice's entries on this app's navbar, naming each link by a key of `K`. @public */
export type AppNavContribution<K extends string> = NavContribution<K, ForgeAppContext<AppEnv>, NavState>;

/** The per-request presentation values a view is rendered against. @public */
export interface RenderContext {
  baseUrl?: string | undefined;
  nonce: string;
  /** What the shared navbar shows this request's viewer. */
  nav: NavState;
}

/** What one slice adds to the app's CSRF policy: targets whose tokens bind no session, and paths it neither mints nor verifies on. @public */
export type AppCsrfScope = Pick<MiddlewareCsrfPolicy, "unboundPaths" | "exclude">;

type RpcBindingList = [
  // Each RPC binding as a [name, type] pair: a list, not an interface, so a copy that drops every slice still lints.
  ["AUTH", AuthBackChannelBinding], // feature:auth
];

/** The bindings `forge cf gen env` types as a bare `Fetcher`, retyped as the RPC methods they expose. @public */
export type AppRpcBindings = { [Binding in RpcBindingList[number] as Binding[0]]: Binding[1] };

/** This Worker's bindings, as declared in `wrangler.jsonc`. @public */
export type AppEnv = Omit<Env, keyof AppRpcBindings> & AppRpcBindings;

/** The channels every logger this app builds writes to, chosen per env. @public */
export type AppLogChannels = (env: AppEnv) => LogChannel[];

/** The request context every controller, guard and view of this app receives. @public */
export type AppContext = ForgeAppContext<AppEnv, Record<string, string>, AppConfig>;

/** What `#app/relax` adds to the app, which every build but `forge cf dev` resolves to nothing. @public */
export interface DevWiring {
  csp: Partial<SecurityHeadersOptions>;
  mail?: Mailer | undefined; // feature:email
  /** Registers dev-only routes, ahead of the asset catch-all. */
  mount?: ((app: Forge<AppEnv>) => void) | undefined;
  /** The bar links to the routes `mount` registers. */
  nav?: AppNavContribution<string> | undefined;
}
