import { routePaths } from "@y-core/forge/router";
import { defineSiteConfig } from "@y-core/forge/site";
import { iconTarget } from "@y-core/forge/tooling/assets";

import { SITE_ORIGIN } from "../src/app/config";
// feature:auth:begin
import { accountRouteMap, adminPageRouteMap, adminRouteMap, AUTH_APPROVAL_PATH, authPageRouteMap, authRouteMap } from "../src/auth/routes";
// feature:auth:end
import { contactRouteMap } from "../src/contact/routes"; /* feature:contact */
import { SERVICE_WORKER_PATH } from "../src/model/offline";
import { routes } from "../src/routes";
import { showcaseRouteMap } from "../src/showcase/routes"; /* feature:showcase */
import assets from "./assets.config";
import { ASSET_PUBLIC_PREFIX } from "./paths";

const served = [
  ...routePaths(routes),
  ...routePaths(showcaseRouteMap), // feature:showcase
  ...routePaths(contactRouteMap), // feature:contact
  ...routePaths(authPageRouteMap), // feature:auth
  ...routePaths(authRouteMap), // feature:auth
  ...routePaths(accountRouteMap), // feature:auth
  ...routePaths(adminRouteMap), // feature:auth
  ...routePaths(adminPageRouteMap), // feature:auth
  AUTH_APPROVAL_PATH, // feature:auth
];

const { icons } = assets;
const files = [
  ...(icons ? icons.outputs.map((output) => iconTarget(icons, output).path) : []),
  ...(assets.js?.serviceWorker ? [SERVICE_WORKER_PATH] : []),
];

export default defineSiteConfig({
  origin: SITE_ORIGIN,
  pages: served,
  robots: { rules: [] },
  zone: { allow: { action: "managed_challenge", paths: served, prefixes: [`${ASSET_PUBLIC_PREFIX}/`], files } },
});
