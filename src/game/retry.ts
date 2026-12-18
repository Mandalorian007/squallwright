// "Try again" (D-032, was D-030a): every lost battle of a standard run can be played again from
// its start, with the hearts the player had when it began, as often as they like. The run ends
// only if the player chooses "Give up run". The battle the tutorial teaches keeps its own offer
// (practice: no give-up button). Retries send nothing to the hub.
//
// The battle's start is kept in its own slot of the engine save store (CLAUDE.md 7), so a reload
// mid-battle (or on the loss panel) still knows where "Try again" goes. Pure: the scene makes
// the store with `createSaveStore(retryStoreOptions())`.

import type { GameState } from '../rules/types';

/** The save payload version for the retry slot (`start` is optional, so v1 saves still read). */
export const RETRY_SAVE_VERSION = 1;

export interface RetryRecord {
  version: 1;
  /** D-030a's spent "once" retries. Kept so old saves validate; no longer read. */
  used: string[];
  /** The start of the run battle now being played (`battleKey`), after auto-deploy. */
  start?: { key: string; state: GameState; seconds?: number } | null;
}

/**
 * What a loss offers:
 *  - `tutorial`: the battle that teaches (Try again; nothing ends the run here);
 *  - `always`: any other standard run battle (Try again, or Give up run);
 *  - null: the loss ends it (daily, situations, bots, a battle with no run).
 */
export type RetryOffer = 'tutorial' | 'always' | null;

/** The part of the engine's `SaveStore<RetryRecord>` these helpers use. */
export interface RetryStore {
  get(): unknown;
  set(data: RetryRecord): boolean;
  flush?(): boolean;
}

export function emptyRetry(): RetryRecord {
  return { version: 1, used: [], start: null };
}

export function isRetryRecord(v: unknown): v is RetryRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Partial<RetryRecord>;
  if (r.version !== 1 || !Array.isArray(r.used) || !r.used.every((s) => typeof s === 'string'))
    return false;
  const s = r.start;
  if (s === undefined || s === null) return true;
  return (
    typeof s === 'object' &&
    typeof s.key === 'string' &&
    typeof s.state === 'object' &&
    s.state !== null
  );
}

/** Options for `createSaveStore` (slot `thunderclap:squallwright:retry`). */
export function retryStoreOptions() {
  return {
    game: 'squallwright',
    slot: 'retry',
    version: RETRY_SAVE_VERSION,
    defaults: emptyRetry,
    schema: isRetryRecord,
  };
}

function load(store: RetryStore | null): RetryRecord {
  try {
    const v = store?.get();
    return isRetryRecord(v) ? { version: 1, used: [], start: v.start ?? null } : emptyRetry();
  } catch {
    return emptyRetry();
  }
}

function write(store: RetryStore, r: RetryRecord): void {
  try {
    store.set(r);
    store.flush?.();
  } catch {
    // Storage can fail in any way; the worst case is a retry from the scene's own start.
  }
}

/** Which run battle a state is in: `<seed>/<region>/<battle index>`, or null off a run battle. */
export function battleKey(state: GameState | null): string | null {
  const run = state?.run;
  if (!run || !run.region || !state?.battle) return null;
  return `${run.seed}/${run.region}/${run.battleIndex}`;
}

/**
 * Remember `state` as the start of its battle, unless that battle's start is already kept (a
 * reload mid-battle, or a retry, re-enters the same battle: its first start stands).
 */
export function keepStart(store: RetryStore | null, state: GameState): void {
  const key = battleKey(state);
  if (!key || !store) return;
  const r = load(store);
  if (r.start && r.start.key === key) return;
  write(store, { ...r, start: { key, state: structuredClone(state) } });
}

/** The kept start of `state`'s battle (a copy), or null if none is kept for it. */
export function startOf(store: RetryStore | null, state: GameState): GameState | null {
  const key = battleKey(state);
  if (!key) return null;
  const s = load(store).start;
  return s && s.key === key ? structuredClone(s.state) : null;
}

/**
 * Add a lost attempt's play seconds to the kept start (a retry sends nothing to the hub, but the
 * time was played: the battle's eventual report counts it, so a run's play time stays honest).
 */
export function addRetrySeconds(store: RetryStore | null, state: GameState, seconds: number): void {
  const key = battleKey(state);
  if (!key || !store) return;
  const r = load(store);
  if (!r.start || r.start.key !== key) return;
  const add = Math.max(0, Math.floor(seconds));
  write(store, { ...r, start: { ...r.start, seconds: (r.start.seconds ?? 0) + add } });
}

/** Seconds played in this battle's lost attempts (`addRetrySeconds`). */
export function retrySeconds(store: RetryStore | null, state: GameState): number {
  const key = battleKey(state);
  const s = key ? load(store).start : null;
  return s && s.key === key && typeof s.seconds === 'number' ? s.seconds : 0;
}

/** Forget the kept start (the run was given up, or is over). */
export function forgetStart(store: RetryStore | null): void {
  if (!store) return;
  const r = load(store);
  if (r.start) write(store, { ...r, start: null });
}

/**
 * Which retry a battle offers if it is lost (D-032):
 *  - `teaches`: it is the battle the tutorial teaches (practice);
 *  - `runBattle`: it is a standard run's battle, played by hand (not a bot, situation or daily).
 */
export function retryOffer(o: { teaches: boolean; runBattle: boolean }): RetryOffer {
  if (!o.runBattle) return null;
  return o.teaches ? 'tutorial' : 'always';
}
