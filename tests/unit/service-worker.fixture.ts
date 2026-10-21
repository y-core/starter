import type { ServiceWorkerScope } from "../../src/client/service-worker";

type Listener = (event: never) => void;

function keyOf(request: RequestInfo | URL): string {
  if (typeof request === "string") return request;
  return request instanceof URL ? request.href : request.url;
}

/** A Request that reports the credentials mode it was built with, which Bun's own does not. */
export class SpecRequest extends Request {
  readonly #credentials: RequestCredentials;

  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(input, init);
    this.#credentials = init?.credentials ?? (input instanceof SpecRequest ? input.credentials : "same-origin");
  }

  override get credentials(): RequestCredentials {
    return this.#credentials;
  }
}

/** An in-memory Cache that records what it was asked to store, and can be told to refuse it. */
export class FakeCache implements Cache {
  readonly entries = new Map<string, Response>();
  readonly added: Request[] = [];
  readonly addedAll: string[][] = [];
  addFailure: Error | null = null;
  addAllFailure: Error | null = null;

  async add(request: RequestInfo | URL): Promise<void> {
    if (this.addFailure) throw this.addFailure;
    this.added.push(request instanceof Request ? request : new Request(request));
  }

  async addAll(requests: Iterable<RequestInfo>): Promise<void> {
    this.addedAll.push([...requests].map(keyOf));
    if (this.addAllFailure) throw this.addAllFailure;
  }

  async delete(request: RequestInfo | URL): Promise<boolean> {
    return this.entries.delete(keyOf(request));
  }

  async keys(): Promise<ReadonlyArray<Request>> {
    return [...this.entries.keys()].map((url) => new Request(url));
  }

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    return this.entries.get(keyOf(request));
  }

  async matchAll(): Promise<ReadonlyArray<Response>> {
    return [...this.entries.values()];
  }

  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    this.entries.set(keyOf(request), response);
  }
}

/** An in-memory CacheStorage whose deletes settle a macrotask late and land in the shared log. */
export class FakeCacheStorage implements CacheStorage {
  readonly named = new Map<string, FakeCache>();
  readonly opened: string[] = [];
  readonly #log: string[];

  constructor(log: string[]) {
    this.#log = log;
  }

  get default(): Cache {
    return this.cache("default");
  }

  cache(name: string): FakeCache {
    const existing = this.named.get(name);
    if (existing) return existing;
    const created = new FakeCache();
    this.named.set(name, created);
    return created;
  }

  async open(name: string): Promise<Cache> {
    this.opened.push(name);
    return this.cache(name);
  }

  async has(name: string): Promise<boolean> {
    return this.named.has(name);
  }

  async keys(): Promise<string[]> {
    return [...this.named.keys()];
  }

  async delete(name: string): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    this.#log.push(`delete:${name}`);
    return this.named.delete(name);
  }

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    for (const cache of this.named.values()) {
      const hit = await cache.match(request);
      if (hit) return hit;
    }
    return undefined;
  }
}

/** A service worker global scope with a listener map, in-memory caches and a recording network. */
export interface FakeScope {
  readonly scope: ServiceWorkerScope;
  readonly caches: FakeCacheStorage;
  readonly log: string[];
  readonly fetched: Request[];
  install(): Promise<unknown>;
  activate(): Promise<unknown>;
  fetch(request: Request): Promise<Response> | undefined;
}

/** Creates a fake scope at `origin` whose network answers with `network`. */
export function createFakeScope(origin: string, network: (request: Request) => Promise<Response>): FakeScope {
  const listeners = new Map<string, Listener>();
  const log: string[] = [];
  const fetched: Request[] = [];
  const caches = new FakeCacheStorage(log);

  const scope: ServiceWorkerScope = {
    addEventListener(type: string, listener: Listener) {
      listeners.set(type, listener);
    },
    location: { origin },
    clients: {
      claim: async () => {
        log.push("claim");
      },
    },
    caches,
    fetch: (request) => {
      fetched.push(request);
      return network(request);
    },
  };

  const listenerFor = (type: string): Listener => {
    const listener = listeners.get(type);
    if (!listener) throw new Error(`no ${type} listener was attached`);
    return listener;
  };

  const lifecycle = (type: string): Promise<unknown> => {
    const waited: Promise<unknown>[] = [];
    listenerFor(type)({ waitUntil: (promise: Promise<unknown>) => waited.push(promise) } as never);
    if (waited.length === 0) throw new Error(`the ${type} listener extended nothing`);
    return Promise.all(waited);
  };

  return {
    scope,
    caches,
    log,
    fetched,
    install: () => lifecycle("install"),
    activate: () => lifecycle("activate"),
    fetch(request) {
      let responded: Promise<Response> | undefined;
      const event = { request, respondWith: (response: Response | Promise<Response>) => (responded = Promise.resolve(response)) };
      listenerFor("fetch")(event as never);
      return responded;
    },
  };
}
