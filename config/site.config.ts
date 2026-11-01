import { routePaths } from "@y-core/forge/router";
import { defineSiteConfig } from "@y-core/forge/site";
import { iconTarget } from "@y-core/forge/tooling/assets";

import { SITE_ORIGIN } from "../src/app/config";
import { accountRouteMap, adminRouteMap, AUTH_APPROVAL_PATH, authPageRouteMap, authRouteMap } from "../src/auth/routes"; /* feature:auth */
import { contactRouteMap } from "../src/contact/routes"; /* feature:contact */
import { SERVICE_WORKER_PATH } from "../src/model/offline";
import { routes } from "../src/routes";
import { showcaseRouteMap } from "../src/showcase/routes"; /* feature:showcase */
import { uploadsRouteMap } from "../src/uploads/routes"; /* feature:uploads */
import assets from "./assets.config";

const DYNAMIC_SEGMENT = /[:*(]/;

const served = [
  ...routePaths(routes),
  ...routePaths(showcaseRouteMap), // feature:showcase
  ...routePaths(contactRouteMap), // feature:contact
  ...routePaths(uploadsRouteMap), // feature:uploads
  ...routePaths(authPageRouteMap), // feature:auth
  ...routePaths(authRouteMap), // feature:auth
  ...routePaths(accountRouteMap), // feature:auth
  ...routePaths(adminRouteMap), // feature:auth
  AUTH_APPROVAL_PATH, // feature:auth
];

const requirePublicPrefix = (prefix: string | undefined): string => {
  if (prefix === undefined) throw new Error("config/assets.config.ts states no paths.publicPrefix, so the asset tree cannot be allowed");
  return prefix;
};
const assetPrefix = requirePublicPrefix(assets.paths?.publicPrefix);

const paths = served.filter((path) => !DYNAMIC_SEGMENT.test(path));
const patternPrefixes = served.filter((path) => DYNAMIC_SEGMENT.test(path)).map((path) => path.slice(0, path.search(DYNAMIC_SEGMENT)));
const { icons } = assets;
const files = [
  ...(icons ? icons.outputs.map((output) => iconTarget(icons, output).path) : []),
  ...(assets.js?.serviceWorker ? [SERVICE_WORKER_PATH] : []),
];

export default defineSiteConfig({
  origin: SITE_ORIGIN,
  pages: paths,
  robots: { rules: [] },
  zone: { allow: { action: "managed_challenge", paths, prefixes: [`${assetPrefix}/`, ...patternPrefixes], files } },
});
