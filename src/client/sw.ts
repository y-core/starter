import { PRECACHE_URLS, PRECACHE_VERSION } from "@y-core/forge/assets/precache";

import { OFFLINE_PATH } from "../model/offline";
import { attachPrecache, type ServiceWorkerScope } from "./service-worker";

declare const self: ServiceWorkerScope;

attachPrecache(self, { urls: PRECACHE_URLS, version: PRECACHE_VERSION, offlinePath: OFFLINE_PATH });
