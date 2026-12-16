/**
 * The worker as the build writes it (workerSource), run against a fake worker global: what it
 * precaches, which requests it answers and how, and that it never touches another origin.
 */
import { describe, expect, it, vi } from 'vitest';
import { CACHE_PREFIX, precacheFiles, RETIRED_PREFIXES, swConfig, workerSource } from './build';
import type { SwCache, SwFetchEvent } from './sw';

const SCOPE = 'https://example.github.io/squallwright/';
const FILES = precacheFiles([
  'index.html',
  'assets/index-abc.js',
  'assets/face-xyz.woff2',
  'manifest.webmanifest',
  'apple-touch-icon.png',
]);

type Handler = (e: unknown) => void;

function boot(opts: { cache?: string; online?: boolean; slow?: boolean; existing?: string[] }) {
  const handlers = new Map<string, Handler>();
  const stores = new Map<string, Map<string, Response>>();
  for (const name of opts.existing ?? []) stores.set(name, new Map());
  const online = { on: opts.online ?? true };
  const network: string[] = [];
  const timers: (() => void)[] = [];
  const store = (name: string): SwCache => {
    let m = stores.get(name);
    if (!m) {
      m = new Map();
      stores.set(name, m);
    }
    const map = m;
    return {
      addAll: async (reqs) => {
        for (const r of reqs) {
          expect(r.cache).toBe('reload');
          map.set(r.url, new Response(`cached ${r.url}`));
        }
      },
      match: async (url) => map.get(url)?.clone(),
    };
  };
  const self = {
    registration: { scope: SCOPE },
    location: { origin: new URL(SCOPE).origin },
    caches: {
      open: async (n: string) => store(n),
      keys: async () => [...stores.keys()],
      delete: async (n: string) => stores.delete(n),
    },
    fetch: (req: Request) => {
      network.push(req.url);
      if (!online.on) return Promise.reject(new TypeError('Failed to fetch'));
      if (opts.slow) return new Promise<Response>(() => undefined);
      return Promise.resolve(new Response(`network ${req.url}`));
    },
    skipWaiting: vi.fn(async () => undefined),
    setTimeout: (fn: () => void) => timers.push(fn),
    addEventListener: (type: string, fn: Handler) => handlers.set(type, fn),
  };
  const config = swConfig(FILES, opts.cache ?? 'h1');
  new Function('self', workerSource(config))(self);

  const lifecycle = async (type: 'install' | 'activate') => {
    let wait: Promise<unknown> = Promise.resolve();
    handlers.get(type)?.({ waitUntil: (p: Promise<unknown>) => (wait = p) });
    await wait;
  };
  /** The worker's answer, or null when it leaves the request to the browser. */
  const request = async (url: string, init: { mode?: string; method?: string } = {}) => {
    const box: { answer: Promise<Response> | null } = { answer: null };
    const req = new Request(url, { method: init.method ?? 'GET' });
    if (init.mode) Object.defineProperty(req, 'mode', { value: init.mode });
    const e: SwFetchEvent = { request: req, respondWith: (r) => (box.answer = r) };
    handlers.get('fetch')?.(e);
    return box.answer ? (await box.answer).text() : null;
  };
  return { handlers, stores, network, online, timers, self, config, lifecycle, request };
}

describe('the offline worker', () => {
  it('precaches every built file, under the scope, past the HTTP cache', async () => {
    const w = boot({});
    await w.lifecycle('install');
    const cache = w.stores.get(w.config.cache);
    expect([...(cache?.keys() ?? [])].sort()).toEqual(FILES.map((f) => SCOPE + f).sort());
    expect(w.config.cache).toBe(`${CACHE_PREFIX}h1`);
  });

  it("deletes its own old caches on activate, never another game's", async () => {
    const w = boot({
      cache: 'new',
      existing: [
        `${CACHE_PREFIX}old`,
        `${RETIRED_PREFIXES[0]}abc`,
        'last-rune-v3',
        'graveward-cache',
      ],
    });
    await w.lifecycle('install');
    await w.lifecycle('activate');
    expect([...w.stores.keys()].sort()).toEqual(
      [`${CACHE_PREFIX}new`, 'graveward-cache', 'last-rune-v3'].sort(),
    );
  });

  it('serves hashed assets from the cache first', async () => {
    const w = boot({});
    await w.lifecycle('install');
    w.network.length = 0;
    expect(await w.request(`${SCOPE}assets/index-abc.js`)).toBe(
      `cached ${SCOPE}assets/index-abc.js`,
    );
    expect(await w.request(`${SCOPE}assets/index-abc.js?v=2`)).toBe(
      `cached ${SCOPE}assets/index-abc.js`,
    );
    expect(w.network).toEqual([]);
  });

  it('loads the page from the network first, so a new deploy arrives', async () => {
    const w = boot({});
    await w.lifecycle('install');
    expect(await w.request(SCOPE, { mode: 'navigate' })).toBe(`network ${SCOPE}`);
    expect(await w.request(`${SCOPE}index.html`)).toBe(`network ${SCOPE}index.html`);
  });

  it("offline, the page is this build's cached index.html", async () => {
    const w = boot({});
    await w.lifecycle('install');
    w.online.on = false;
    expect(await w.request(`${SCOPE}?seed=3`, { mode: 'navigate' })).toBe(
      `cached ${SCOPE}index.html`,
    );
    expect(await w.request(`${SCOPE}assets/face-xyz.woff2`)).toBe(
      `cached ${SCOPE}assets/face-xyz.woff2`,
    );
  });

  it('a network slower than the timeout plays from the cache', async () => {
    const w = boot({ slow: true });
    await w.lifecycle('install');
    const answer = w.request(SCOPE, { mode: 'navigate' });
    await Promise.resolve();
    expect(w.timers).toHaveLength(1);
    w.timers[0]?.();
    expect(await answer).toBe(`cached ${SCOPE}index.html`);
  });

  it('leaves other origins, other paths, and non-GET requests alone', async () => {
    const w = boot({});
    await w.lifecycle('install');
    w.network.length = 0;
    expect(await w.request('https://hub.example.com/report')).toBeNull();
    expect(await w.request('https://evil.example/squallwright/assets/index-abc.js')).toBeNull();
    expect(await w.request('https://example.github.io/last-rune/index.html')).toBeNull();
    expect(await w.request(`${SCOPE}assets/index-abc.js`, { method: 'POST' })).toBeNull();
    // Not precached, same origin: left to the browser too.
    expect(await w.request(`${SCOPE}assets/other.js`)).toBeNull();
    expect(w.network).toEqual([]);
  });

  it('takes over only when asked', async () => {
    const w = boot({});
    w.handlers.get('message')?.({ data: { type: 'nope' } });
    w.handlers.get('message')?.({ data: null });
    expect(w.self.skipWaiting).not.toHaveBeenCalled();
    w.handlers.get('message')?.({ data: { type: 'skip-waiting' } });
    expect(w.self.skipWaiting).toHaveBeenCalledOnce();
  });
});

describe('the build side', () => {
  it('precaches every file but the worker and source maps, sorted', () => {
    expect(precacheFiles(['sw.js', 'b.js', 'a\\c.css', 'b.js.map', 'a.js', 'a.js'])).toEqual([
      'a.js',
      'a/c.css',
      'b.js',
    ]);
  });

  it('writes the config on one line check-dist can read', () => {
    const src = workerSource(swConfig(['index.html'], 'abc'));
    const line = src.match(/^const SW_CONFIG = (\{.*\});$/m);
    expect(line && JSON.parse(line[1] ?? '')).toMatchObject({
      cache: `${CACHE_PREFIX}abc`,
      files: ['index.html'],
      index: 'index.html',
    });
    expect(src).toContain('url.origin !== origin');
    expect(src).not.toMatch(/\bimport\b|importScripts|https?:\/\//);
  });
});
