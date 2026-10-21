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
import assets from "./assets";

const DYNAMIC_SEGMENT = /[:*(]/;

const served: string[] = routePaths(routes);
served.push(...routePaths(showcaseRouteMap)); /* feature:showcase */
served.push(...routePaths(contactRouteMap)); /* feature:contact */
served.push(...routePaths(uploadsRouteMap)); /* feature:uploads */
served.push(...routePaths(authPageRouteMap)); /* feature:auth */
served.push(...routePaths(authRouteMap)); /* feature:auth */
served.push(...routePaths(accountRouteMap)); /* feature:auth */
served.push(...routePaths(adminRouteMap)); /* feature:auth */
served.push(AUTH_APPROVAL_PATH); /* feature:auth */

const assetPrefix = assets.paths?.publicPrefix;
if (assetPrefix === undefined) throw new Error("config/assets.ts states no paths.publicPrefix, so the asset tree cannot be allowed");

const paths = served.filter((path) => !DYNAMIC_SEGMENT.test(path));
const patternPrefixes = served.filter((path) => DYNAMIC_SEGMENT.test(path)).map((path) => path.slice(0, path.search(DYNAMIC_SEGMENT)));
const { icons } = assets;
const files = icons ? icons.outputs.map((output) => iconTarget(icons, output).path) : [];
if (assets.js?.serviceWorker) files.push(SERVICE_WORKER_PATH);

export default defineSiteConfig({
  origin: SITE_ORIGIN,
  pages: paths,
  robots: { rules: [] },
  zone: { allow: { action: "managed_challenge", paths, prefixes: [`${assetPrefix}/`, ...patternPrefixes], files } },
});
