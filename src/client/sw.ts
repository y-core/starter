import { attachPrecache } from "@y-core/forge/assets/client";
import type { ServiceWorkerScope } from "@y-core/forge/assets/client";
import { PRECACHE_URLS, PRECACHE_VERSION } from "@y-core/forge/assets/precache";

import { OFFLINE_PATH } from "../model/offline";

declare const self: ServiceWorkerScope;

attachPrecache(self, { urls: PRECACHE_URLS, version: PRECACHE_VERSION, fallback: OFFLINE_PATH });
