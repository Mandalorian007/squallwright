/**
 * Registers the offline worker (./sw.js, src/game/offline/sw.ts) in production builds, and tells
 * the title when a new build is waiting.
 *
 *   registerOffline()       main.ts calls it once. A no-op in dev and e2e dev servers
 *                           (`import.meta.env.PROD` is false) and where there is no worker
 *                           support. Waits for the page's `load`, so it never competes with boot.
 *   onUpdateReady(fn)       `fn(restart)` runs once a new build has installed and is waiting
 *                           (at once if one already is). Only the title should listen: mid-battle
 *                           the game shows nothing. `restart()` hands over to the new build and
 *                           reloads the page. Returns an unsubscribe.
 *
 * The worker is registered relative to the page (`./sw.js`, scope `./`), so it works from the
 * GitHub Pages sub-path. While the game stays open it looks for a new build each time the page
 * comes back to the foreground (at most once an hour).
 *
 * Saves survive an update: they are in localStorage (the engine save store), which neither the
 * worker nor its cache cleanup touches, and the reload's `pagehide` flushes the store first
 * (game/mobile.ts keepSaved).
 */

/** Runs `fn(restart)` when a new build is ready. */
export type UpdateListener = (restart: () => void) => void;

/** The parts of the browser this module uses (tests pass fakes). */
export interface OfflineEnv {
  container: Pick<ServiceWorkerContainer, 'register' | 'addEventListener' | 'controller'>;
  doc: Pick<Document, 'readyState' | 'visibilityState' | 'addEventListener'>;
  win: Pick<Window, 'addEventListener'>;
  reload: () => void;
  now: () => number;
}

const CHECK_EVERY_MS = 60 * 60 * 1000;

const listeners = new Set<UpdateListener>();
let waiting: ServiceWorker | null = null;
let restartWith: (() => void) | null = null;

/** Subscribe to "a new build is waiting". Returns an unsubscribe. */
export function onUpdateReady(fn: UpdateListener): () => void {
  listeners.add(fn);
  if (waiting && restartWith) fn(restartWith);
  return () => listeners.delete(fn);
}

/** Is a new build waiting? (For a title that mounts after the event.) */
export function updateReady(): boolean {
  return waiting !== null;
}

function browserEnv(): OfflineEnv | null {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  return {
    container: navigator.serviceWorker,
    doc: document,
    win: window,
    reload: () => location.reload(),
    now: () => performance.now(),
  };
}

/**
 * Register the worker. `enabled` defaults to production builds only; tests pass an env.
 * Never throws: an offline worker is a bonus, not a requirement to play.
 */
export function registerOffline(
  opts: { enabled?: boolean; env?: OfflineEnv | null } = {},
): Promise<void> {
  const enabled = opts.enabled ?? import.meta.env.PROD;
  const env = opts.env === undefined ? browserEnv() : opts.env;
  if (!enabled || !env) return Promise.resolve();
  const { container, doc, win } = env;

  const ready = (worker: ServiceWorker) => {
    // The very first install is not an update: nothing was controlling this page.
    if (!container.controller) return;
    waiting = worker;
    restartWith = () => {
      let reloaded = false;
      container.addEventListener('controllerchange', () => {
        if (reloaded) return;
        reloaded = true;
        env.reload();
      });
      worker.postMessage({ type: 'skip-waiting' });
    };
    for (const fn of listeners) fn(restartWith);
  };

  const watch = (reg: ServiceWorkerRegistration) => {
    if (reg.waiting) ready(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const next = reg.installing;
      if (!next) return;
      next.addEventListener('statechange', () => {
        if (next.state === 'installed') ready(next);
      });
    });
    let checked = env.now();
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState !== 'visible' || env.now() - checked < CHECK_EVERY_MS) return;
      checked = env.now();
      // Offline, the check fails quietly; the next one tries again.
      reg.update().catch(() => undefined);
    });
  };

  const go = () =>
    container
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then(watch)
      .catch((err: unknown) => console.warn('offline: no service worker', err));

  if (doc.readyState === 'complete') return go();
  return new Promise<void>((resolve) => {
    win.addEventListener('load', () => void go().then(resolve), { once: true });
  });
}

/** Tests only: forget the module's state. */
export function resetOfflineForTests(): void {
  listeners.clear();
  waiting = null;
  restartWith = null;
}
