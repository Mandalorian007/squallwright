/**
 * The service worker (the offline lane): once the game has loaded, it plays with no network.
 *
 * `swMain` is the whole worker. The build (vite.config.ts, `offlineWorker`) writes it into
 * dist/sw.js as `(<swMain source>)(self, <config>)`, with the precache list taken from Vite's
 * output. So it must stay self-contained: it reads nothing from outside its own body (no
 * imports, no module constants), only its two arguments. Unit tests run the emitted text.
 *
 * What it does:
 *   - install: precache every built file (`config.files`, relative to the worker's scope) into
 *     one cache named for this build. Fetched with `cache: 'reload'`, past the HTTP cache.
 *   - activate: delete this game's caches from older builds (by `config.prefix`, and every
 *     cache under a `config.retired` prefix from the game's old name), never another game's:
 *     every game on github.io shares one origin, so one Cache Storage.
 *   - fetch: only GET, only on this origin, only under the worker's scope. Everything else is
 *     left alone (no respondWith): the worker never caches or proxies a cross-origin request.
 *       the page (a navigation, `./` or `./index.html`): network first, with a timeout, then
 *         this build's cached index.html. A new deploy arrives on the next load.
 *       a precached file (hashed assets, fonts, the manifest, the icon): cache first.
 *       anything else: untouched.
 *   - message `{ type: 'skip-waiting' }`: a waiting worker takes over (the "Restart" of the
 *     update line, src/game/offline/register.ts). Never on its own: a new build waits until the
 *     player restarts from the title, or closes every tab of the game.
 *
 * It does not claim open pages: the load that installs it stays on the network throughout, and
 * the next load is the first one it serves.
 *
 * Saves are untouched: they live in localStorage (the engine save store), which a worker cannot
 * see and Cache Storage cleanup never reaches.
 */

/** The build's facts, written into sw.js by the build. */
export interface SwConfig {
  /** This build's cache: `${prefix}${hash of every built file}`. */
  cache: string;
  /** Every cache of this game starts with this; activate deletes the others that do. */
  prefix: string;
  /** Prefixes this game's caches had under an older name; activate deletes every cache under them. */
  retired?: string[];
  /** Every built file, relative to the scope (`index.html`, `assets/index-abc.js`, …). */
  files: string[];
  /** The page, relative to the scope. */
  index: string;
  /** How long a page load waits on the network before it falls back to the cache (ms). */
  navTimeoutMs: number;
}

/** The parts of the worker's global this file uses (src/ is typed for the DOM, not workers). */
export interface SwEvent {
  waitUntil(p: Promise<unknown>): void;
}
export interface SwFetchEvent {
  request: Request;
  respondWith(r: Promise<Response>): void;
}
export interface SwMessageEvent {
  data: unknown;
}
export interface SwCache {
  addAll(requests: Request[]): Promise<void>;
  match(request: string): Promise<Response | undefined>;
}
export interface SwCaches {
  open(name: string): Promise<SwCache>;
  keys(): Promise<string[]>;
  delete(name: string): Promise<boolean>;
}
export interface SwScope {
  registration: { scope: string };
  location: { origin: string };
  caches: SwCaches;
  fetch: (request: Request) => Promise<Response>;
  skipWaiting(): Promise<void>;
  setTimeout(fn: () => void, ms: number): unknown;
  addEventListener(type: 'install' | 'activate', fn: (e: SwEvent) => void): void;
  addEventListener(type: 'fetch', fn: (e: SwFetchEvent) => void): void;
  addEventListener(type: 'message', fn: (e: SwMessageEvent) => void): void;
}

export function swMain(scope: SwScope, config: SwConfig): void {
  const base = scope.registration.scope;
  const origin = scope.location.origin;
  const at = (path: string): string => new URL(path, base).href;
  const precached = new Set<string>();
  for (const f of config.files) precached.add(at(f));
  const indexUrl = at(config.index);
  // The worker's own network: same-origin game files only (the fetch handler's guard).
  const { fetch: fromNetwork } = scope;
  const network = (req: Request): Promise<Response> => fromNetwork.call(scope, req);
  const fromCache = (url: string): Promise<Response | undefined> =>
    scope.caches.open(config.cache).then((c) => c.match(url));

  scope.addEventListener('install', (e) => {
    e.waitUntil(
      scope.caches
        .open(config.cache)
        .then((c) => c.addAll([...precached].map((u) => new Request(u, { cache: 'reload' })))),
    );
  });

  scope.addEventListener('activate', (e) => {
    e.waitUntil(
      scope.caches
        .keys()
        .then((names) =>
          Promise.all(
            names
              .filter(
                (n) =>
                  (n.startsWith(config.prefix) && n !== config.cache) ||
                  (config.retired ?? []).some((p) => n.startsWith(p)),
              )
              .map((n) => scope.caches.delete(n)),
          ),
        ),
    );
  });

  scope.addEventListener('message', (e) => {
    const data = e.data as { type?: unknown } | null;
    if (data && data.type === 'skip-waiting') void scope.skipWaiting();
  });

  /** The network, unless it fails or is slower than the timeout: then this build's page. */
  const page = (req: Request): Promise<Response> =>
    new Promise<Response>((resolve, reject) => {
      let done = false;
      const fallback = (err: unknown) => {
        if (done) return;
        done = true;
        fromCache(indexUrl).then(
          (hit) => (hit ? resolve(hit) : reject(err)),
          () => reject(err),
        );
      };
      scope.setTimeout(() => fallback(new Error('network timeout')), config.navTimeoutMs);
      network(req).then((res) => {
        if (done) return;
        done = true;
        resolve(res);
      }, fallback);
    });

  /** This build's copy, else the network. A miss is not stored: the cache is the precache. */
  const file = (req: Request, url: string): Promise<Response> =>
    fromCache(url).then(
      (hit) => hit ?? network(req),
      () => network(req),
    );

  scope.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== origin || !url.href.startsWith(base)) return;
    const clean = url.origin + url.pathname;
    if (req.mode === 'navigate' || clean === base || clean === indexUrl) {
      e.respondWith(page(req));
      return;
    }
    if (precached.has(clean)) e.respondWith(file(req, clean));
  });
}
