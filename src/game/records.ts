/**
 * records21: the lifetime record behind the title's Records page. Counts kept on this device in
 * their own slot (`thunderclap:squallwright:records`), apart from the run, plus the hub's
 * achievements earned locally, so the page works with Stormwatch off and without Discord.
 *
 * What is counted (every real battle: run, tutorial, replay and daily; never the sandbox, a
 * situation or a bot):
 *   runsStarted   New run (the tutorial's first run too);
 *   runsWon       a run's end with the Engine broken;
 *   battlesWon    won battles;
 *   bossesBeaten  won battles whose map sets out a boss (region bosses and the final);
 *   drownedBeaten Drowned felled, won or lost (`stats.kills`);
 *   battlesPlayed finished battles (shows the title's Records button).
 * Shown with them, read from their own slots: total stars (game/battles.ts `starSum`) and the
 * best daily streak (game/daily `streaks().longestPlayed`).
 *
 * Achievements use the hub's own rules (stormwatch/rewards.ts `hubRewards`, which the dev fake
 * hub also uses), fed the same payload the hub would get, and only for the battles the hub hears
 * about (a run's non-tutorial battles and the daily), so the local list and the hub agree.
 *
 * Each end is noted once: `seen` keeps the last `MAX_SEEN` keys, so a reload that ends the same
 * battle again counts nothing. Versioned like battles.ts: bump `RECORDS_VERSION` and add a step
 * in `RECORDS_MIGRATIONS` on a shape change. Reset progress empties the slot (`PROGRESS_SLOTS`).
 */
import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import { REGIONS, STORY_REGION_IDS } from '../content/registry';
import type { BattleState, Content, GameState, RunState } from '../rules/types';
import {
  battleEndedPayload,
  battleFacts,
  bossOf,
  EVENT,
  runEndedPayload,
  runFacts,
} from '../stormwatch/payload';
import { battleKey, dailyKey } from '../stormwatch/reporter';
import { ACHIEVEMENTS, achievementsEarned } from '../stormwatch/rewards';
import { type BattleRecord, starSum } from './battles';
import { createDailySave, readRecord, streaks } from './daily';

/** The Records page's numbers (ui/records-page.ts shows them in this order). */
export interface RecordsStats {
  runsStarted: number;
  runsWon: number;
  battlesWon: number;
  bossesBeaten: number;
  drownedBeaten: number;
  bestStreak: number;
  stars: number;
}

/** The record payload version. Bump it, with a step in `RECORDS_MIGRATIONS`, on a shape change. */
export const RECORDS_VERSION = 1;
/** The slot's name, also listed in `PROGRESS_SLOTS` so Reset progress clears it. */
export const RECORDS_SLOT = 'records';
/** How many end keys are remembered for the once-each check. */
export const MAX_SEEN = 64;

export const COUNT_KEYS = [
  'runsStarted',
  'runsWon',
  'battlesWon',
  'bossesBeaten',
  'drownedBeaten',
  'battlesPlayed',
] as const;
export type CountKey = (typeof COUNT_KEYS)[number];

export interface LifetimeRecord extends Record<CountKey, number> {
  version: number;
  /** Hub achievement ids earned on this device. */
  earned: string[];
  /** The last ends noted (newest last), so none counts twice. */
  seen: string[];
}

export type RecordsSave = SaveStore<LifetimeRecord>;

export const emptyRecords = (): LifetimeRecord => ({
  version: RECORDS_VERSION,
  runsStarted: 0,
  runsWon: 0,
  battlesWon: 0,
  bossesBeaten: 0,
  drownedBeaten: 0,
  battlesPlayed: 0,
  earned: [],
  seen: [],
});

/** A v`n` payload to v`n+1`. */
export type RecordsMigration = (data: LifetimeRecord) => LifetimeRecord;
export const RECORDS_MIGRATIONS: Readonly<Record<number, RecordsMigration>> = {};

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

/**
 * Read any stored value as a current record: migrated up from an older version, with malformed
 * fields reset. A payload this build can't read (newer, or no step) is an empty record.
 */
export function readRecords(
  v: unknown,
  migrations: Readonly<Record<number, RecordsMigration>> = RECORDS_MIGRATIONS,
  target: number = RECORDS_VERSION,
): LifetimeRecord {
  if (typeof v !== 'object' || v === null) return emptyRecords();
  let d = v as LifetimeRecord;
  if (!Number.isInteger(d.version) || d.version < 1 || d.version > target) return emptyRecords();
  try {
    while (d.version < target) {
      const step = migrations[d.version];
      if (!step) return emptyRecords();
      const next = step(structuredClone(d));
      if (next?.version !== d.version + 1) return emptyRecords();
      d = next;
    }
  } catch {
    return emptyRecords();
  }
  const out = emptyRecords();
  for (const k of COUNT_KEYS) out[k] = count(d[k]);
  out.version = target;
  out.earned = [...new Set(strings(d.earned))];
  out.seen = strings(d.seen).slice(-MAX_SEEN);
  return out;
}

const isRecord = (v: unknown): v is LifetimeRecord =>
  typeof v === 'object' && v !== null && typeof (v as { version?: unknown }).version === 'number';

/** Open the slot. Tests pass `storage: new MemoryStorage()`, `debounceMs: 0`, `autoFlush: false`. */
export function createRecordsSave(
  opts: { storage?: StorageLike | null; debounceMs?: number; autoFlush?: boolean } = {},
): RecordsSave {
  return createSaveStore<LifetimeRecord>({
    game: 'squallwright',
    slot: RECORDS_SLOT,
    version: 1,
    defaults: emptyRecords,
    schema: isRecord,
    ...opts,
  });
}

/** The record in a store (empty when it can't be read). Never throws. */
export function loadRecords(save: RecordsSave | null): LifetimeRecord {
  if (!save) return emptyRecords();
  try {
    return readRecords(save.get());
  } catch {
    return emptyRecords();
  }
}

/** One end to note: its once-key, what to add to the counts, and the hub event it is, if any. */
export interface RecordEnd {
  key: string;
  add: Partial<Record<CountKey, number>>;
  /** The hub event (`type`, payload) when the hub would hear of it: earns achievements. */
  hub?: { type: string; payload: Record<string, unknown> } | null;
}

/** The record with an end noted (a new object). An end already seen changes nothing. */
export function withEnd(rec: LifetimeRecord, end: RecordEnd): LifetimeRecord {
  if (rec.seen.includes(end.key)) return rec;
  const next: LifetimeRecord = {
    ...rec,
    version: RECORDS_VERSION,
    earned: [...rec.earned],
    seen: [...rec.seen, end.key].slice(-MAX_SEEN),
  };
  for (const k of COUNT_KEYS) next[k] = rec[k] + count(end.add[k]);
  if (end.hub) {
    for (const id of achievementsEarned(end.hub.type, end.hub.payload))
      if (!next.earned.includes(id)) next.earned.push(id);
  }
  return next;
}

/** Note an end in the store, flushed at once. Returns the record. Never throws. */
export function noteEnd(save: RecordsSave | null, end: RecordEnd): LifetimeRecord {
  const rec = loadRecords(save);
  const next = withEnd(rec, end);
  if (save && next !== rec) {
    try {
      save.set(next);
      save.flush();
    } catch {
      // Storage can fail in any way; the battle still counted where it was played.
    }
  }
  return next;
}

/** A new run began. */
export const runStart = (run: Pick<RunState, 'seed'>): RecordEnd => ({
  key: `run|${run.seed}`,
  add: { runsStarted: 1 },
});

/** How a battle was played, beside its state (main.ts has it from the battle scene). */
export interface EndContext {
  tutorial: boolean;
  daily: { date: string; attempt: number } | null;
  playSeconds: number;
}

/**
 * The ends a finished battle makes: the battle, and the run's end when it closed the run. Empty
 * for a state with no battle. `sandbox` is the dev sandbox map (never counted).
 */
export function battleEnds(
  s: GameState,
  info: EndContext,
  content: Pick<Content, 'maps' | 'units'>,
  sandbox: string,
): RecordEnd[] {
  const b: BattleState | null | undefined = s.battle;
  if (!b || b.mapId === sandbox) return [];
  const won = b.phase === 'won';
  const boss = bossOf(b, content);
  const run = s.run;
  // The hub hears of a run's non-tutorial battles and the daily (main.ts reportBattle).
  const told = info.daily !== null || (!!run && !info.tutorial);
  const facts = battleFacts(b, {
    playSeconds: info.playSeconds,
    boss,
    dailyDate: info.daily?.date ?? null,
  });
  const where = info.daily
    ? dailyKey(info.daily.date, info.daily.attempt)
    : run
      ? battleKey(run, b)
      : `replay|${b.mapId}`;
  const ends: RecordEnd[] = [
    {
      // How the battle ended (its turn, action count, felled count and final dice) parts two
      // tries of the same battle (a Try again, a replay); the same end seen again keeps its key.
      key: `battle|${where}|${b.phase}|${b.turn}|${b.seq}|${b.stats.kills}|${JSON.stringify(b.rng.ai)}`,
      add: {
        battlesPlayed: 1,
        battlesWon: won ? 1 : 0,
        bossesBeaten: won && boss ? 1 : 0,
        drownedBeaten: b.stats.kills,
      },
      hub: told
        ? {
            type: EVENT.battleEnded,
            payload: battleEndedPayload(facts) as unknown as Record<string, unknown>,
          }
        : null,
    },
  ];
  if (run && (run.stage === 'won' || run.stage === 'lost')) {
    ends.push({
      key: `run-end|${run.seed}`,
      add: { runsWon: run.stage === 'won' ? 1 : 0 },
      hub: {
        type: EVENT.runEnded,
        payload: runEndedPayload(
          runFacts(run, { durationMs: 0, playSeconds: 0 }),
        ) as unknown as Record<string, unknown>,
      },
    });
  }
  return ends;
}

/** One row of the Records page's achievement list. */
export interface AchievementRow {
  id: string;
  title: string;
  earned: boolean;
}

/**
 * The region-boss achievement a won map earns (null for any other map), from the content's boss
 * maps and the registry's achievements.
 */
export function bossAchievementOf(
  regions: Record<string, { id: string; bossMap?: string | null }>,
): (mapId: string) => string | null {
  return (mapId) => {
    for (const id of STORY_REGION_IDS) {
      if (regions[id]?.bossMap === mapId) return REGIONS[id].achievement?.id ?? null;
    }
    return null;
  };
}

/**
 * The hub's achievements, each earned or not. `wonMaps` (the best-stars record's maps) also
 * counts boss wins from before this record existed: a region's boss map earns its region's
 * achievement, and so the first win too. (Other wins may have been the tutorial, which the hub
 * never hears of, so they earn nothing here.)
 */
export function achievementRows(
  rec: LifetimeRecord,
  wonMaps: readonly string[] = [],
  bossAchievement: (mapId: string) => string | null = () => null,
): AchievementRow[] {
  const got = new Set(rec.earned);
  for (const m of wonMaps) {
    const a = bossAchievement(m);
    if (a) got.add(a).add('first_win');
  }
  return ACHIEVEMENTS.map((a) => ({ id: a.id, title: a.title, earned: got.has(a.id) }));
}

/** The daily record's best streak (days in a row with a squall played). 0 when unreadable. */
export function bestDailyStreak(storage?: StorageLike | null): number {
  try {
    // A fresh read-only view of the daily slot: never written, so it can't clobber the battle's.
    const save = createDailySave({ autoFlush: false, ...(storage ? { storage } : {}) });
    return streaks(readRecord(save), '1970-01-01').longestPlayed;
  } catch {
    return 0;
  }
}

/** What the Records page shows. */
export interface RecordsView {
  stats: RecordsStats;
  achievements: AchievementRow[];
  /** A battle has ended (or a star is held): the title offers the page. */
  due: boolean;
}

/** The page's numbers and rows, from the three slots it reads. */
export function recordsView(
  rec: LifetimeRecord,
  battles: BattleRecord,
  bestStreak: number,
  regions: Record<string, { id: string; bossMap?: string | null }>,
): RecordsView {
  const stars = starSum(battles);
  return {
    stats: {
      runsStarted: rec.runsStarted,
      runsWon: rec.runsWon,
      battlesWon: rec.battlesWon,
      bossesBeaten: rec.bossesBeaten,
      drownedBeaten: rec.drownedBeaten,
      bestStreak,
      stars,
    },
    achievements: achievementRows(rec, Object.keys(battles.best), bossAchievementOf(regions)),
    due: rec.battlesPlayed > 0 || stars > 0,
  };
}
