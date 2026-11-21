import { attachPrecache } from "@y-core/forge/assets/client";
import type { ServiceWorkerScope } from "@y-core/forge/assets/client";
import { PRECACHE_URLS, PRECACHE_VERSION } from "@y-core/forge/assets/precache";

import { OFFLINE_PATH } from "../model/offline";

declare const self: ServiceWorkerScope;

attachPrecache(self, { urls: PRECACHE_URLS, version: PRECACHE_VERSION, fallback: OFFLINE_PATH });

const isPreviousWorkerCache = (name: string): boolean => /^[0-9a-f]{16,}$/.test(name);

self.addEventListener("activate", (event) => {
  event.waitUntil(self.caches.keys().then((names) => Promise.all(names.filter(isPreviousWorkerCache).map((name) => self.caches.delete(name)))));
});
