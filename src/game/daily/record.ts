// The Daily Squall's result and record: what a finished squall was, the best result kept per
// date, and the streaks. The record lives in the engine save store under its own key,
// `thunderclap:squallwright:daily` (CLAUDE.md 7, the D-016 pattern), apart from the run slot.
//
// Retries: the squall can be played again on its day. The record keeps the best result for the
// date (`isBetter`) and counts the attempts; the share text uses the best.
//
// Streaks, counted in UTC days:
//   played  consecutive days with any finished squall;
//   won     consecutive days whose best result is a win.
// A streak is current while it reaches today or yesterday: a day not yet played (or not yet won)
// does not break it until the day is over. `longest*` is the longest run ever recorded.

import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import { battleStars } from '../../rules/goals';
import type { BattleResult, BattleState } from '../../rules/types';
import { starsFor } from '../casual';
import { addDays, dayIndex, isDateKey } from './date';
import type { DailySetup } from './setup';

export interface DailyResult {
  date: string;
  mapId: string;
  won: boolean;
  reason: BattleResult['reason'];
  /** Turns played: the turn the battle ended on. */
  turns: number;
  turnLimit: number;
  glass: number;
  glassMax: number;
  houses: number;
  housesSaved: number;
  kills: number;
  wrightsDown: number;
  /** Glass lost on each turn played, turn 1 first. */
  turnLoss: number[];
  /** Stars earned (0 on a loss; on a win 1-3 by D-087: the win, no house hit, the bonus). Absent on older records. */
  stars?: 0 | 1 | 2 | 3;
}

/**
 * A result's stars (D-032). A record from before stars has no hit count, so it is worked out:
 * the squall starts with a full glass and only a house hit takes glass (R-12.1), so on a win
 * `glassMax - glass` is the number of hits, the same count a fresh result scores. The damaged
 * houses are a floor on it (a record with odd glass numbers still never reads more stars than
 * the houses it lost allow).
 */
export function starsOfResult(
  r: Pick<DailyResult, 'won' | 'houses' | 'housesSaved' | 'stars' | 'glass' | 'glassMax'>,
): 0 | 1 | 2 | 3 {
  if (r.stars !== undefined) return r.stars;
  if (!r.won) return 0;
  const lost = Math.max(0, r.glassMax - r.glass);
  return starsFor(Math.max(r.houses - r.housesSaved, lost));
}

/** One date in the record. */
export interface DailyDay {
  best: DailyResult;
  /** Finished attempts on this date (1 on the first). */
  attempts: number;
  /** Whether the first attempt was won. */
  firstWon: boolean;
}

export interface DailyRecord {
  version: 1;
  days: Record<string, DailyDay>;
}

export interface Streaks {
  played: number;
  won: number;
  longestPlayed: number;
  longestWon: number;
}

const houseCount = (b: Pick<BattleState, 'tiles'>) =>
  b.tiles.reduce((n, t) => n + (t.kind === 'house' ? 1 : 0), 0);

/**
 * Follows a squall as it is played, for the per-turn row of the share text. Call `note` with
 * every battle state the controller reaches (a rewind just notes the earlier glass again).
 */
export interface GlassTrack {
  note(battle: BattleState): void;
  /** Glass lost on each turn, turn 1 first, up to the last turn noted. */
  losses(): number[];
}

export function createGlassTrack(glassMax: number): GlassTrack {
  /** Glass last seen on each turn, by turn - 1. */
  const seen: number[] = [];
  return {
    note(b) {
      if (b.turn >= 1) seen[b.turn - 1] = b.glass;
    },
    losses() {
      const out: number[] = [];
      let before = glassMax;
      for (let i = 0; i < seen.length; i++) {
        const g = seen[i] ?? before;
        out.push(Math.max(0, before - g));
        before = g;
      }
      return out;
    },
  };
}

/** The result of a finished squall. Throws if the battle is not over. */
export function dailyResult(
  daily: Pick<DailySetup, 'date' | 'mapId'>,
  battle: BattleState,
  turnLoss: number[] = [],
): DailyResult {
  const r = battle.result;
  if (!r) throw new RangeError('daily: the battle is not over');
  const houses = houseCount(battle);
  const hit = battle.tiles.reduce((n, t) => n + (t.kind === 'house' && t.hits > 0 ? 1 : 0), 0);
  const turns = Math.max(
    1,
    battle.turnLimit > 0 ? Math.min(battle.turn, battle.turnLimit) : battle.turn,
  );
  const loss = turnLoss.slice(0, turns);
  while (loss.length < turns) loss.push(0);
  return {
    date: daily.date,
    mapId: daily.mapId,
    won: r.outcome === 'won',
    reason: r.reason,
    turns,
    turnLimit: battle.turnLimit,
    glass: battle.glass,
    glassMax: battle.glassMax,
    houses,
    housesSaved: houses - hit,
    kills: battle.stats.kills,
    wrightsDown: battle.stats.wrightsDown,
    turnLoss: loss,
    // fix29a (panel23e #2): the battles' D-087 stars (★ win, ★ no house hit, ★ the bonus goal),
    // so the result agrees with the HUD's bonus pill. A battle with no bonus (an old save) keeps
    // its two old goals, as battleStars does.
    stars: r.outcome === 'won' ? battleStars({ ...battle, phase: 'won' }) || 1 : 0,
  };
}

/** True if `a` beats `b`: a win, then more stars, then more glass, more houses, fewer wrights down, more turns. */
export function isBetter(a: DailyResult, b: DailyResult): boolean {
  const key = (r: DailyResult) => [
    r.won ? 1 : 0,
    starsOfResult(r),
    r.glass,
    r.housesSaved,
    -r.wrightsDown,
    r.turns,
  ];
  const ka = key(a);
  const kb = key(b);
  for (let i = 0; i < ka.length; i++) {
    if ((ka[i] as number) !== (kb[i] as number)) return (ka[i] as number) > (kb[i] as number);
  }
  return false;
}

export const emptyRecord = (): DailyRecord => ({ version: 1, days: {} });

/** The record with `result` added (a new copy; `record` is not changed). */
export function addResult(record: DailyRecord, result: DailyResult): DailyRecord {
  const days = { ...record.days };
  const day = days[result.date];
  days[result.date] = day
    ? {
        best: isBetter(result, day.best) ? result : day.best,
        attempts: day.attempts + 1,
        firstWon: day.firstWon,
      }
    : { best: result, attempts: 1, firstWon: result.won };
  return { version: 1, days };
}

function runBack(has: (date: string) => boolean, today: string): number {
  let d = has(today) ? today : addDays(today, -1);
  let n = 0;
  while (has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

function longest(dates: string[]): number {
  const idx = dates.map(dayIndex).sort((a, b) => a - b);
  let best = 0;
  let cur = 0;
  for (let i = 0; i < idx.length; i++) {
    cur = i > 0 && idx[i] === (idx[i - 1] as number) + 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
  }
  return best;
}

/** The streaks as of `today` (a UTC date key). */
export function streaks(record: DailyRecord, today: string): Streaks {
  const days = record.days;
  const played = (d: string) => d in days;
  const won = (d: string) => days[d]?.best.won === true;
  const all = Object.keys(days).filter(isDateKey);
  return {
    played: runBack(played, today),
    won: runBack(won, today),
    longestPlayed: longest(all),
    longestWon: longest(all.filter(won)),
  };
}

const isRecord = (v: unknown): v is DailyRecord =>
  typeof v === 'object' &&
  v !== null &&
  (v as { version?: unknown }).version === 1 &&
  typeof (v as { days?: unknown }).days === 'object' &&
  (v as { days?: unknown }).days !== null;

export type DailySave = SaveStore<DailyRecord>;

/**
 * Open the daily slot (`thunderclap:squallwright:daily`). Tests pass `storage: new
 * MemoryStorage()`, `debounceMs: 0` and `autoFlush: false`.
 */
export function createDailySave(
  opts: { storage?: StorageLike | null; debounceMs?: number; autoFlush?: boolean } = {},
): DailySave {
  return createSaveStore<DailyRecord>({
    game: 'squallwright',
    slot: 'daily',
    version: 1,
    defaults: emptyRecord,
    schema: isRecord,
    ...opts,
  });
}

/** The record in the store; an empty one if it can't be read. */
export function readRecord(save: DailySave): DailyRecord {
  try {
    return save.get();
  } catch {
    return emptyRecord();
  }
}

/** Add a result to the store and flush it now (a finished squall is worth keeping at once). */
export function recordResult(save: DailySave, result: DailyResult): DailyRecord {
  const next = addResult(readRecord(save), result);
  try {
    save.set(next);
    save.flush();
  } catch {
    // Storage can fail in any way; the record still holds for this session.
  }
  return next;
}
