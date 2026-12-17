/**
 * The real Stormwatch client (D-028): the engine's hub client (`createStormwatch`: Discord
 * sign-in, session, `me`, `pending`, `unlink`) plus its durable events outbox (`createEvents`),
 * behind the game's seam (./client.ts). ./index.ts builds it only when `STORMWATCH_HUB_URL` is
 * set; with the switch null nothing here runs. Last Rune's client is the model.
 *
 * What the seam needs that the engine leaves to the game:
 *   - **The Discord name.** The session is a token; the name comes from `me()`. It is kept at
 *     `NAME_KEY` so "Linked as X" shows at once on later boots, and refreshed by `boot()`.
 *   - **What linking claimed.** The hub moves waiting grants to the account when the player links,
 *     but the redirect drops the page. So `signIn()` remembers the ids `pending()` last returned
 *     (`CLAIM_KEY`); after the round trip `boot()` finds them in `me().wardrobe` and returns them
 *     as `claimed` (they are not also sent to `onGrants`).
 *   - **A link that ended.** A session from an earlier visit that `me()` finds dead (401:
 *     unlinked elsewhere, expired) is forgotten and reported once as `ended`.
 *
 * The engine's `completeSignIn` runs at construction, so `#sw_session` / `#sw_error` leave the
 * address bar before anything else reads it: build this early in boot. Nothing here throws into
 * the game; the outbox's `onError` is silent and it retries by itself.
 */
import { createEvents, type Events } from '@thunderclap-engine/engine/events';
import { defaultHost } from '@thunderclap-engine/engine/host';
import type { StorageLike } from '@thunderclap-engine/engine/save';
import {
  createStormwatch,
  type FetchLike,
  type Grant as HubGrant,
  type SignInResult as HubSignInResult,
  type StormwatchMe,
  type StormwatchPage,
} from '@thunderclap-engine/engine/stormwatch';
import type { BootResult, Grant, StormwatchClient } from './client';
import { STORMWATCH_GAME_ID } from './config';
import type { SquallwrightEvents } from './payload';

/** The last Discord name `me()` gave. */
export const NAME_KEY = 'thunderclap:squallwright:sw-name';
/** Grant ids waiting when the player left to sign in (JSON string array). */
export const CLAIM_KEY = 'thunderclap:squallwright:sw-claim';

type HubEvents = { [K in keyof SquallwrightEvents]: Record<string, unknown> };

/** The hub's grant in the game's words: `id` is the item id for items, else the rule id. */
export function toGrant(g: HubGrant): Grant {
  return { kind: g.kind, id: g.item_id ?? g.rule_id, title: g.title };
}

export interface RealClientOptions {
  readonly hubUrl: string;
  /** Tests pass these; the game takes the defaults (page fetch, host storage, window, Date.now). */
  readonly fetcher?: FetchLike;
  readonly storage?: StorageLike | null;
  readonly page?: StormwatchPage;
  readonly clock?: () => number;
  readonly timers?: {
    setTimeout(fn: () => void, ms: number): unknown;
    clearTimeout(handle: unknown): void;
  };
  /** Where `online` / `pageshow` are heard (null for none). Default `window`. */
  readonly win?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
  /** Events batching window, ms (engine default 1500). */
  readonly liveDelayMs?: number;
  /** Tests only: allow an http://127.0.0.1 hub. */
  readonly allowLoopbackHttp?: boolean;
}

export interface RealClient extends StormwatchClient {
  /** The events outbox (tests read and flush it). */
  readonly events: Events<HubEvents>;
}

export function createRealClient(opts: RealClientOptions): RealClient {
  const storage = opts.storage !== undefined ? opts.storage : defaultHost().storage.open();
  const timers = opts.timers ?? {
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>),
  };
  const sw = createStormwatch({
    hubUrl: opts.hubUrl,
    gameId: STORMWATCH_GAME_ID,
    storage,
    ...(opts.fetcher ? { fetch: opts.fetcher } : {}),
    ...(opts.page ? { page: opts.page } : {}),
    ...(opts.clock ? { clock: opts.clock } : {}),
    ...(opts.allowLoopbackHttp ? { allowLoopbackHttp: true } : {}),
  });
  // Early: take `#sw_session` / `#sw_error` out of the address bar before anything reads it.
  let returned: HubSignInResult;
  try {
    returned = sw.completeSignIn();
  } catch {
    returned = { status: 'none' };
  }

  const listeners = new Set<(g: Grant[]) => void>();
  const tell = (grants: readonly HubGrant[]) => {
    if (grants.length === 0) return;
    const mapped = grants.map(toGrant);
    for (const fn of [...listeners]) {
      try {
        fn(mapped);
      } catch {
        // A listener's bug must not stop the others or the sender.
      }
    }
  };

  const read = (key: string): string | null => {
    try {
      return storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const write = (key: string, value: string | null) => {
    try {
      if (value === null) storage?.removeItem(key);
      else storage?.setItem(key, value);
    } catch {
      // Storage blocked: the name shows as "Discord" and a claim is not announced. Harmless.
    }
  };

  let name: string | null = sw.getSession() ? read(NAME_KEY) : null;
  /** The grants `pending()` last returned: what linking will claim. */
  let lastPending: readonly HubGrant[] = [];

  /** `me()`, quietly: null when signed out, unreachable or refused. */
  const fetchMe = async (): Promise<StormwatchMe | null> => {
    try {
      const me = await sw.me();
      if (me) {
        name = me.account.name;
        write(NAME_KEY, name);
      }
      return me;
    } catch {
      return null;
    }
  };

  const events = createEvents<HubEvents, HubGrant>({
    gameId: STORMWATCH_GAME_ID,
    identity: sw.identity,
    transport: sw.transport,
    storage,
    timers,
    ...(opts.win !== undefined ? { win: opts.win } : {}),
    ...(opts.clock ? { clock: opts.clock } : {}),
    ...(opts.liveDelayMs !== undefined ? { liveDelayMs: opts.liveDelayMs } : {}),
    onGrants: (grants) => tell(grants),
    // A failed send is retried by the outbox and never shown to the player.
    onError: () => {},
  });

  /** Just linked: fetch the name, then find what the link claimed. */
  const linked = async (): Promise<BootResult> => {
    const claim = read(CLAIM_KEY);
    write(CLAIM_KEY, null);
    const me = await fetchMe();
    let claimed: Grant[] = [];
    if (me && claim) {
      let ids: Set<string>;
      try {
        ids = new Set(JSON.parse(claim) as string[]);
      } catch {
        ids = new Set();
      }
      claimed = me.wardrobe.filter((g) => ids.has(g.grant_id)).map(toGrant);
    }
    lastPending = [];
    return { kind: 'linked', name: name ?? 'Discord', claimed };
  };

  const complete = async (): Promise<BootResult> => {
    if (returned.status === 'signed-in') return linked();
    if (returned.status === 'error') return { kind: 'error', code: returned.error };
    if (!sw.getSession()) return { kind: 'none' };
    // Linked on an earlier visit: refresh the name, and notice a session the hub no longer
    // honours (`me()` forgets it on a 401).
    await fetchMe();
    if (sw.getSession()) return { kind: 'none' };
    name = null;
    write(NAME_KEY, null);
    return { kind: 'ended' };
  };

  let booting: Promise<BootResult> | null = null;

  return {
    enabled: true,
    events,
    emit(type, payload) {
      try {
        events.emit(type as keyof HubEvents, payload);
      } catch {
        // A fact that can't be queued is lost quietly; the game goes on.
      }
    },
    boot() {
      booting ??= complete().catch((): BootResult => ({ kind: 'none' }));
      return booting;
    },
    async signIn() {
      try {
        write(
          CLAIM_KEY,
          lastPending.length ? JSON.stringify(lastPending.map((g) => g.grant_id)) : null,
        );
        sw.startDiscordSignIn();
      } catch {
        // Could not leave (no document): the player stays, nothing breaks.
      }
    },
    async unlink() {
      try {
        await sw.unlink();
      } catch {
        // A 401 means the hub already let this device go (the engine forgot the session);
        // anything else keeps the link, and the caller says so.
        if (sw.getSession()) return false;
      }
      name = null;
      write(NAME_KEY, null);
      return true;
    },
    name: () => (sw.getSession() ? (name ?? 'Discord') : null),
    async pending() {
      try {
        if (sw.getSession()) return [];
        lastPending = await sw.pending();
        return lastPending.map(toGrant);
      } catch {
        return [];
      }
    },
    onGrants(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
