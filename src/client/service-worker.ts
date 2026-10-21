/** The slice of a service worker's global scope that the precache handlers use. */
export interface ServiceWorkerScope {
  addEventListener(type: "install" | "activate", listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: "fetch", listener: (event: FetchEvent) => void): void;
  readonly location: { readonly origin: string };
  readonly clients: { claim(): Promise<void> };
  readonly caches: CacheStorage;
  fetch(request: Request): Promise<Response>;
}

/** What one service worker precaches, the cache it names after the build, and the page it serves offline. */
export interface PrecachePlan {
  urls: readonly string[];
  version: string;
  offlinePath: string;
}

/** Attaches install, activate and fetch handlers that precache the app shell and fall back to the offline page. */
export function attachPrecache(scope: ServiceWorkerScope, plan: PrecachePlan): void {
  const offlineUrl = new URL(plan.offlinePath, scope.location.origin).href;
  const precached = new Set(plan.urls);

  const serveOffline = async (): Promise<Response> => {
    const cache = await scope.caches.open(plan.version);
    return (await cache.match(offlineUrl)) ?? Response.error();
  };

  const serveCached = async (request: Request): Promise<Response> => {
    const cache = await scope.caches.open(plan.version);
    return (await cache.match(request)) ?? scope.fetch(request);
  };

  scope.addEventListener("install", (event) => {
    event.waitUntil(
      scope.caches
        .open(plan.version)
        .then((cache) => Promise.all([cache.addAll([...plan.urls]), cache.add(new Request(offlineUrl, { credentials: "omit" }))])),
    );
  });

  scope.addEventListener("activate", (event) => {
    event.waitUntil(
      scope.caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => key !== plan.version).map((key) => scope.caches.delete(key))))
        .then(() => scope.clients.claim()),
    );
  });

  scope.addEventListener("fetch", (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== scope.location.origin) return;
    if (request.mode === "navigate") {
      event.respondWith(scope.fetch(request).catch(serveOffline));
      return;
    }
    if (precached.has(url.pathname)) event.respondWith(serveCached(request));
  });
}
