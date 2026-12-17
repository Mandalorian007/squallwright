/**
 * Stormwatch for the game (D-028). Nothing outside src/stormwatch/ imports an implementation:
 *
 *   installStormwatch()   once, early in main.ts (before createGame), so a sign-in's
 *                         `#sw_session` / `#sw_error` leaves the address bar first. Picks:
 *                           - `?sw=fake` on a dev build: the local fake (./fake.ts);
 *                           - a dev build without `?sw=real`: the no-op (never the real hub);
 *                           - `STORMWATCH_HUB_URL` null (the kill switch): the no-op;
 *                           - otherwise the real client (./real.ts); noop if it can't be built.
 *                         It starts `boot()` (memoized), so the UI awaits the same result.
 *   getStormwatch()       the installed client (noop before install): the UI's way in. The
 *                         title, the run-end line, toasts and the waiting note read
 *                         `getStormwatch()` and hide every Discord control while `!enabled`.
 *   createGameReporter()  the once-each-way reporter on the installed client, or null while
 *                         the client is the no-op (then nothing is stored or built).
 *   isFatal               the crash-card filter (./fatal.ts) for `createGame({ crash })`.
 */
import { defaultHost } from '@thunderclap-engine/engine/host';
import type { StorageLike } from '@thunderclap-engine/engine/save';
import type { Content } from '../rules/types';
import type { StormwatchClient } from './client';
import { STORMWATCH_HUB_URL } from './config';
import { createFakeClient, readFakeState } from './fake';
import { noopClient } from './noop';
import { createRealClient } from './real';
import { createReporter, type Reporter } from './reporter';

export type { BootResult, Grant, StormwatchClient } from './client';
export { isFatal, isStormwatchFailure } from './fatal';
export type { Reporter } from './reporter';
export { abandoned, battleKey, dailyKey } from './reporter';

let current: StormwatchClient = noopClient;
let fakeHub = false;
let installed = false;

function storage(): StorageLike | null {
  try {
    return defaultHost().storage.open();
  } catch {
    return null;
  }
}

/**
 * Which hub a dev page may use (launch1): `?sw=fake` the local fake, `?sw=real` the configured
 * hub, anything else none. A dev server, a screenshot script or an e2e spec never reaches the
 * real hub unless it asks to (before, every dev page sent CORS preflights to the staging hub).
 * Production builds never call this: they always use the configured hub.
 */
export function devHub(search: string): 'fake' | 'real' | 'off' {
  const sw = new URLSearchParams(search).get('sw');
  return sw === 'fake' ? 'fake' : sw === 'real' ? 'real' : 'off';
}

function pick(): StormwatchClient {
  // Dev builds only: the local fake hub for e2e and screenshots (`?sw=fake`), the real hub only
  // when asked for (`?sw=real`), otherwise none. Production builds drop this branch, and the
  // fake with it (check-dist fails a bundle that keeps it).
  const dev = import.meta.env.DEV ? devHub(location.search) : null;
  if (dev === 'off') return noopClient;
  if (dev === 'fake') {
    const store = storage();
    const fake = createFakeClient({
      storage: store,
      href: () => location.href,
      replaceUrl: (url) => history.replaceState(history.state, '', url),
      navigate: (url) => {
        location.assign(url);
        location.reload();
      },
    });
    // e2e reads what the fake heard: `window.__swFake.events()`.
    (window as unknown as { __swFake: unknown }).__swFake = {
      events: () => readFakeState(store)?.events ?? [],
      state: () => readFakeState(store),
    };
    fakeHub = true;
    return fake;
  }
  // `__SW_ON__` (vite.config.ts) is a build constant, so with the URL null the real client and
  // the engine's hub code are dropped from the bundle, not just never called.
  if (!__SW_ON__ || STORMWATCH_HUB_URL === null) return noopClient;
  // Stormwatch is never the game's problem: if the client can't be built (storage or crypto
  // refused), the game plays on without it.
  return createRealClient({ hubUrl: STORMWATCH_HUB_URL });
}

/** Build the client once and start its `boot()`. Safe to call again (returns the same one). */
export function installStormwatch(): StormwatchClient {
  if (installed) return current;
  installed = true;
  try {
    current = pick();
  } catch (e) {
    console.warn('[stormwatch] off for this page:', e);
    current = noopClient;
  }
  void current.boot().catch(() => {});
  return current;
}

/** The installed client; the no-op client before `installStormwatch()`. */
export function getStormwatch(): StormwatchClient {
  return current;
}

/** The local fake hub is installed (dev builds, `?sw=fake`): e2e may report from bot play. */
export function usingFakeHub(): boolean {
  return fakeHub;
}

/** The game's reporter on the installed client; null while Stormwatch is off. */
export function createGameReporter(
  content: Pick<Content, 'maps' | 'units'>,
  client: StormwatchClient = current,
): Reporter | null {
  if (!client.enabled) return null;
  try {
    return createReporter({ sink: client, storage: storage(), content, now: () => Date.now() });
  } catch {
    return null;
  }
}
