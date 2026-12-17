/**
 * A local stand-in for the Stormwatch hub, for dev and e2e only (`?sw=fake` on a dev build;
 * ./index.ts never picks it in a production build, and check-dist fails a bundle holding it).
 * No network: its state lives in storage under `FAKE_STATE_KEY`, so it survives the sign-in
 * redirect.
 *
 * Query flags (read once at boot):
 *   sw=fake           use this client
 *   sw_linked=1       start signed in
 *   sw_pending=1      start with a reward waiting (unlinked): Wright's Oilskin
 *   sw_name=<name>    the Discord name sign-in returns (default "Stormchaser")
 *   sw_fail=<code>    sign-in comes back with `#sw_error=<code>` instead of a session
 *   sw_ended=1        a link from an earlier visit the hub no longer honours: boot reports `ended`
 *   sw_unlink_fail=1  unlink can't reach the hub (the link is kept)
 *
 * It behaves like the hub manifest (docs/workstreams/hub.md, Rewards): each fact earns the
 * achievements and items its rules grant, once each, held as pending while unlinked; XP comes
 * back as `xp` grants (the UI keeps them silent). Linking claims what was pending. Every emitted
 * event is kept in the state's `events` list, which e2e reads (`window.__swFake`, index.ts).
 */
import type { StorageLike } from '@thunderclap-engine/engine/save';
import type { BootResult, Grant, StormwatchClient } from './client';
import { REGION_BOSSES } from './payload';

export const FAKE_STATE_KEY = 'thunderclap:squallwright:sw-fake';

export interface FakeState {
  /** The linked Discord name, or null when signed out. */
  session: string | null;
  pending: Grant[];
  /** Grants owned by the linked account. */
  owned: Grant[];
  events: { type: string; payload: Record<string, unknown> }[];
}

export interface FakeEnv {
  readonly storage: Pick<StorageLike, 'getItem' | 'setItem'> | null;
  /** The page URL (search and hash are read from it). */
  href(): string;
  /** Replace the URL without reloading (clears the sign-in hash). */
  replaceUrl(url: string): void;
  /** Go to a URL and reload (the sign-in redirect). */
  navigate(url: string): void;
  /** Delay before grants come back, ms (a hub round trip). Default 300. */
  readonly delayMs?: number;
}

export const OILSKIN: Grant = {
  kind: 'item',
  id: 'back.squallwright.oilskin',
  title: "Wright's Oilskin",
};
export const ALMANAC: Grant = {
  kind: 'item',
  id: 'off.squallwright.almanac',
  title: 'The Last Almanac',
};

const ach = (id: string, title: string): Grant => ({ kind: 'achievement', id, title });

/**
 * The hub's Squallwright rules, mirrored for dev (the hub decides for real). What one event
 * earns, before "once" is applied.
 */
export function fakeRewards(type: string, p: Record<string, unknown>): Grant[] {
  const out: Grant[] = [];
  const n = (k: string) => (typeof p[k] === 'number' ? (p[k] as number) : -1);
  if (type === 'squallwright.battle_ended') {
    if (n('play_seconds') >= 45) out.push({ kind: 'xp', id: 'battle_xp', title: '5 XP' });
    if (p.won !== true) return out;
    out.push(ach('first_win', 'Weather Written'));
    const boss = typeof p.boss === 'string' ? p.boss : null;
    if (boss === REGION_BOSSES.reedwater) out.push(ach('reedwater', 'Reedwater Held'));
    if (boss === REGION_BOSSES['gale-cliffs']) out.push(ach('gale_cliffs', 'The Cliffs Stand'));
    if (boss === REGION_BOSSES['rime-fens']) out.push(ach('rime_fens', 'Lanterns Relit'));
    const regionBoss = boss !== null && boss !== REGION_BOSSES['drowned-bay'];
    if (regionBoss) out.push(OILSKIN);
    if (boss && n('houses_lost') === 0) out.push(ach('every_lamp', 'Every Lamp Lit'));
    if (p.daily === true) out.push(ach('daily', 'Weathered the Squall'));
  } else if (type === 'squallwright.run_ended') {
    if (n('battles_won') >= 3) out.push({ kind: 'xp', id: 'run_xp', title: '25 XP' });
    if (p.won === true) out.push(ach('engine', 'The Engine Broken'), ALMANAC);
  }
  return out;
}

export function createFakeClient(env: FakeEnv): StormwatchClient {
  const q = new URL(env.href()).searchParams;
  const delay = env.delayMs ?? 300;
  const fakeName = q.get('sw_name') || 'Stormchaser';
  const listeners = new Set<(g: Grant[]) => void>();

  let state: FakeState = readFakeState(env.storage) ?? {
    session: q.get('sw_linked') ? fakeName : null,
    pending: q.get('sw_pending') ? [OILSKIN] : [],
    owned: [],
    events: [],
  };
  const store = () => {
    try {
      env.storage?.setItem(FAKE_STATE_KEY, JSON.stringify(state));
    } catch {
      // A fake: storage blocked just means nothing persists.
    }
  };
  store();

  const tell = (grants: Grant[]) => {
    if (grants.length === 0) return;
    setTimeout(() => {
      for (const fn of [...listeners]) {
        try {
          fn(grants);
        } catch {
          // As the real client: one listener's bug stops nothing.
        }
      }
    }, delay);
  };
  const has = (g: Grant) =>
    g.kind !== 'xp' && [...state.pending, ...state.owned].some((o) => o.id === g.id);

  let booting: Promise<BootResult> | null = null;
  const complete = (): BootResult => {
    const now = new URL(env.href());
    const hash = new URLSearchParams(now.hash.replace(/^#/, ''));
    const token = hash.get('sw_session');
    const error = hash.get('sw_error');
    if (!token && !error) {
      if (!state.session || !q.get('sw_ended')) return { kind: 'none' };
      state = { ...state, session: null };
      store();
      return { kind: 'ended' };
    }
    now.hash = '';
    env.replaceUrl(now.toString());
    if (error) return { kind: 'error', code: error };
    const claimed = state.pending;
    state = { ...state, session: fakeName, pending: [], owned: [...state.owned, ...claimed] };
    store();
    return { kind: 'linked', name: fakeName, claimed };
  };

  return {
    enabled: true,
    emit(type, payload) {
      state.events.push({ type, payload: { ...payload } });
      const earned: Grant[] = [];
      for (const g of fakeRewards(type, payload)) {
        if (has(g)) continue;
        earned.push(g);
        if (g.kind === 'xp') continue;
        if (state.session) state.owned.push(g);
        else state.pending.push(g);
      }
      store();
      tell(earned);
    },
    boot() {
      booting ??= Promise.resolve().then(complete);
      return booting;
    },
    async signIn() {
      const back = new URL(env.href());
      const fail = q.get('sw_fail');
      back.hash = fail ? `sw_error=${encodeURIComponent(fail)}` : 'sw_session=fake-session';
      env.navigate(back.toString());
    },
    async unlink() {
      await new Promise((r) => setTimeout(r, Math.min(delay, 200)));
      if (q.get('sw_unlink_fail')) return false;
      state = { ...state, session: null };
      store();
      return true;
    },
    name: () => state.session,
    pending: async () => (state.session ? [] : [...state.pending]),
    onGrants(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

/** The fake's state as stored (e2e and the dev handle read it). */
export function readFakeState(storage: Pick<StorageLike, 'getItem'> | null): FakeState | null {
  try {
    const raw = storage?.getItem(FAKE_STATE_KEY);
    return raw ? (JSON.parse(raw) as FakeState) : null;
  } catch {
    return null;
  }
}
