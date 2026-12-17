// "Try this battle again" (D-030a): a standard run's first battle, lost, can be played again
// from its start once per run; the battle the tutorial teaches can be played again as often as
// it is lost, and never ends the run. This file decides which offer a battle gets and remembers
// the runs whose one retry is spent, in its own slot of the engine save store (CLAUDE.md 7).
// Pure: the scene makes the store with `createSaveStore(retryStoreOptions())`.

/** The save payload version for the retry slot. */
export const RETRY_SAVE_VERSION = 1;

/** Runs remembered; the oldest are forgotten past this (a run is long over by then). */
const MAX_RUNS = 16;

export interface RetryRecord {
  version: 1;
  /** Seeds of the runs whose one retry was offered on a loss (and so is spent). */
  used: string[];
}

/**
 * What a loss offers: `tutorial` (the battle that teaches: try again, the run never ends here),
 * `once` (a run's first battle: try again once, or end the run), or null (the loss ends the run).
 */
export type RetryOffer = 'tutorial' | 'once' | null;

/** The part of the engine's `SaveStore<RetryRecord>` these helpers use. */
export interface RetryStore {
  get(): unknown;
  set(data: RetryRecord): boolean;
  flush?(): boolean;
}

export function emptyRetry(): RetryRecord {
  return { version: 1, used: [] };
}

export function isRetryRecord(v: unknown): v is RetryRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Partial<RetryRecord>;
  return r.version === 1 && Array.isArray(r.used) && r.used.every((s) => typeof s === 'string');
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
    return isRetryRecord(v) ? { version: 1, used: [...v.used] } : emptyRetry();
  } catch {
    return emptyRetry();
  }
}

/** The run's one retry is spent. No store: never spent (the offer can't be remembered anyway). */
export function retryUsed(store: RetryStore | null, seed: string): boolean {
  return load(store).used.includes(seed);
}

/** Spend the run's one retry, now (written at once, so a reload can't win it back). */
export function spendRetry(store: RetryStore | null, seed: string): void {
  if (!store) return;
  const r = load(store);
  if (r.used.includes(seed)) return;
  r.used.push(seed);
  if (r.used.length > MAX_RUNS) r.used.splice(0, r.used.length - MAX_RUNS);
  try {
    store.set(r);
    store.flush?.();
  } catch {
    // Storage can fail in any way; the worst case is one more retry.
  }
}

/**
 * Which retry a battle offers if it is lost (D-030a):
 *  - `teaches`: it is the battle the tutorial teaches, so a loss never ends the run;
 *  - `runBattleOne`: it is a standard run's first battle (flow.ts `isRunBattleOne`);
 *  - `used`: that run's one retry is already spent.
 */
export function retryOffer(o: {
  teaches: boolean;
  runBattleOne: boolean;
  used: boolean;
}): RetryOffer {
  if (!o.runBattleOne) return null;
  if (o.teaches) return 'tutorial';
  return o.used ? null : 'once';
}
