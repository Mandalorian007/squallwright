/**
 * levels21: the battle record. Every battle the player has won keeps its best stars (1-3), in
 * its own slot (`thunderclap:squallwright:battles`), apart from the run. A won battle can be
 * played again from the title's Battles list to chase more stars; a replay never touches the run
 * or its Town health.
 *
 * A battle is in the list once it is won (bosses too). The title shows the stars in the record.
 * Reset progress (settings20) empties the slot (`PROGRESS_SLOTS` in game/settings.ts).
 *
 * The payload is versioned (`{ version, best }`). `BATTLES_MIGRATIONS[n]` upgrades a v`n` record
 * to v`n+1`; empty while v1 is the only version. Pure functions here, plus the store opener.
 */
import { createSaveStore, type SaveStore, type StorageLike } from '@thunderclap-engine/engine/save';
import type { GoalId } from '../rules/goals';
import type { BonusDef, MapId, RegionId, RunState } from '../rules/types';
import type { Stars } from './casual';
import { starsOf } from './stars';

/** The record payload version. Bump it, with a step in `BATTLES_MIGRATIONS`, on a shape change. */
export const BATTLES_VERSION = 1;
/** The slot's name, also listed in `PROGRESS_SLOTS` so Reset progress clears it. */
export const BATTLES_SLOT = 'battles';

export interface BattleRecord {
  version: number;
  /** Best stars per won map. A map not here has never been won. */
  best: Record<MapId, Stars>;
  /**
   * fix26b (panel23d #4): the optional goals each map's wins have met (`battleGoals` ids), all
   * wins together, so the Battles list can name the one still to earn. Optional: a record saved
   * before has none, and an older build drops it (no version bump; nothing else changes).
   */
  met?: Record<MapId, GoalId[]>;
}

export type BattlesSave = SaveStore<BattleRecord>;

export const emptyBattles = (): BattleRecord => ({ version: BATTLES_VERSION, best: {} });

const isStars = (n: unknown): n is Stars => n === 1 || n === 2 || n === 3;
const GOAL_IDS: readonly GoalId[] = ['houses', 'quick', 'heroes', 'bonus'];
const isGoal = (g: unknown): g is GoalId => GOAL_IDS.includes(g as GoalId);

/** A v`n` payload to v`n+1`. */
export type BattlesMigration = (data: BattleRecord) => BattleRecord;
export const BATTLES_MIGRATIONS: Readonly<Record<number, BattlesMigration>> = {};

/**
 * Read any stored value as a current record: migrated up from an older version, with malformed
 * entries dropped. A payload this build can't read (newer, or no step) is an empty record.
 */
export function readBattles(
  v: unknown,
  migrations: Readonly<Record<number, BattlesMigration>> = BATTLES_MIGRATIONS,
  target: number = BATTLES_VERSION,
): BattleRecord {
  if (typeof v !== 'object' || v === null) return emptyBattles();
  let d = v as BattleRecord;
  if (!Number.isInteger(d.version) || d.version < 1 || d.version > target) return emptyBattles();
  try {
    while (d.version < target) {
      const step = migrations[d.version];
      if (!step) return emptyBattles();
      const next = step(structuredClone(d));
      if (next?.version !== d.version + 1) return emptyBattles();
      d = next;
    }
  } catch {
    return emptyBattles();
  }
  const best: Record<MapId, Stars> = {};
  if (typeof d.best === 'object' && d.best !== null) {
    for (const [k, n] of Object.entries(d.best)) if (isStars(n)) best[k] = n;
  }
  const met: Record<MapId, GoalId[]> = {};
  if (typeof d.met === 'object' && d.met !== null) {
    for (const [k, gs] of Object.entries(d.met)) {
      if (!Array.isArray(gs)) continue;
      const ok = [...new Set(gs.filter(isGoal))];
      if (ok.length) met[k] = ok;
    }
  }
  return Object.keys(met).length ? { version: target, best, met } : { version: target, best };
}

const isRecord = (v: unknown): v is BattleRecord =>
  typeof v === 'object' && v !== null && typeof (v as { version?: unknown }).version === 'number';

/** Open the slot. Tests pass `storage: new MemoryStorage()`, `debounceMs: 0`, `autoFlush: false`. */
export function createBattlesSave(
  opts: { storage?: StorageLike | null; debounceMs?: number; autoFlush?: boolean } = {},
): BattlesSave {
  return createSaveStore<BattleRecord>({
    game: 'squallwright',
    slot: BATTLES_SLOT,
    version: 1,
    defaults: emptyBattles,
    schema: isRecord,
    ...opts,
  });
}

/** The record in a store (empty when it can't be read). Never throws. */
export function loadBattles(save: BattlesSave | null): BattleRecord {
  if (!save) return emptyBattles();
  try {
    return readBattles(save.get());
  } catch {
    return emptyBattles();
  }
}

/** A map's best stars (0: never won). */
export function bestOf(record: BattleRecord, mapId: MapId): 0 | Stars {
  return record.best[mapId] ?? 0;
}

/**
 * The record with a win added (a new object; the better of the old and new stars is kept).
 * `met`: the optional goals this win met (fix26b), added to those of earlier wins.
 */
export function withWin(
  record: BattleRecord,
  mapId: MapId,
  stars: number,
  met: readonly GoalId[] = [],
): BattleRecord {
  const s: Stars = stars >= 3 ? 3 : stars === 2 ? 2 : 1;
  const old = bestOf(record, mapId);
  const out: BattleRecord = {
    version: BATTLES_VERSION,
    best: { ...record.best, [mapId]: old > s ? (old as Stars) : s },
  };
  const was = record.met?.[mapId] ?? [];
  const goals = [...new Set([...was, ...met.filter(isGoal)])];
  if (record.met || goals.length) {
    out.met = { ...record.met };
    if (goals.length) out.met[mapId] = goals;
  }
  return out;
}

/** What a win did to the record: the best before and after it. */
export interface WinNote {
  before: 0 | Stars;
  best: Stars;
  /** The win beat the old best (a first win counts). */
  improved: boolean;
}

/** Record a win in the store, flushed at once. Returns what changed. Never throws. */
export function noteWin(
  save: BattlesSave | null,
  mapId: MapId,
  stars: number,
  met: readonly GoalId[] = [],
): WinNote {
  const rec = loadBattles(save);
  const before = bestOf(rec, mapId);
  const next = withWin(rec, mapId, stars, met);
  const best = bestOf(next, mapId) as Stars;
  const newGoal = (next.met?.[mapId]?.length ?? 0) !== (rec.met?.[mapId]?.length ?? 0);
  if (save && (best !== before || newGoal)) {
    try {
      save.set(next);
      save.flush();
    } catch {
      // Storage can fail in any way; the win still counted in the battle.
    }
  }
  return { before, best, improved: best > before };
}

/** Every star in the record. */
export function starSum(record: BattleRecord): number {
  let n = 0;
  for (const s of Object.values(record.best)) n += s;
  return n;
}

/**
 * Stars already earned on a saved run (D-032 marks) folded into the record, so a player who won
 * battles before the record existed finds them in the list. Marks name a region and a battle
 * index; the run's `regionMaps` names the map (the index past the pool is the region's boss).
 */
export function withRunStars(
  record: BattleRecord,
  run: RunState | null | undefined,
  bossOf: (region: RegionId) => MapId | undefined,
): BattleRecord {
  if (!run) return record;
  let r = record;
  for (const m of starsOf(run)) {
    const pool = run.regionMaps?.[m.region];
    const id =
      pool?.[m.battle] ?? (pool && m.battle === pool.length ? bossOf(m.region) : undefined);
    if (id) r = withWin(r, id, m.stars);
  }
  return r;
}

/** What the Battles list needs of the content: regions (in order) and map names and kinds. */
export interface ListContent {
  regions: Record<
    RegionId,
    { id: RegionId; name: string; mapPool: readonly MapId[]; bossMap?: MapId | null }
  >;
  maps: Record<MapId, { id: MapId; name: string; kind: string; dev?: boolean; bonus?: BonusDef }>;
}

export interface ListBattle {
  id: MapId;
  name: string;
  boss: boolean;
  best: 0 | Stars;
  /** Won at least once: it can be replayed. */
  unlocked: boolean;
  /**
   * fix26b (panel23d #4): the optional goals still to earn, in star order (houses, then the
   * other), with the map's bonus to word it. Absent when not known (a 2-star win saved before
   * the record kept goals) or when nothing is missing.
   */
  missing?: GoalId[];
  bonus?: BonusDef;
}

export interface ListRegion {
  id: RegionId;
  name: string;
  battles: ListBattle[];
}

/**
 * The Battles list: each region in content order, its pool maps then its boss. Dev maps and maps
 * in no region are left out. Only won battles are unlocked.
 *
 * fix26b (panel23d #4): content order, not run order, on purpose: every run deals each region's
 * battles in its own seeded shuffle (`regionMaps`, R-14.5), so no one order matches "the run";
 * content order is the same for every player and keeps a battle in one place as the list grows.
 */
/**
 * fix30a (panel23f-a: the list said "The Mill Dam" for the fight the battle calls "The Dredger"):
 * the caller's name for a region's boss, which a boss map's row carries in place of the map's
 * name. Absent, or null for a region: the map's name.
 */
export type BossNamer = (region: RegionId) => string | null;

export function battleList(
  content: ListContent,
  record: BattleRecord,
  bossName?: BossNamer,
): ListRegion[] {
  const out: ListRegion[] = [];
  for (const r of Object.values(content.regions)) {
    const ids = [...r.mapPool, ...(r.bossMap ? [r.bossMap] : [])];
    const battles: ListBattle[] = [];
    for (const id of ids) {
      const m = content.maps[id];
      if (!m || m.dev) continue;
      const best = bestOf(record, id);
      const boss = m.kind !== 'battle';
      const row: ListBattle = {
        id,
        name: (boss ? bossName?.(r.id) : null) ?? m.name,
        boss,
        best,
        unlocked: best > 0,
      };
      const missing = missingGoals(m, best, record.met?.[id]);
      if (missing) row.missing = missing;
      if (m.bonus) row.bonus = m.bonus;
      battles.push(row);
    }
    if (battles.length) out.push({ id: r.id, name: r.name, battles });
  }
  return out;
}

/** A won map's optional goals in star order: no house hit, then its bonus (or the old second). */
function goalIdsOf(m: { kind: string; bonus?: BonusDef }): GoalId[] {
  return ['houses', m.bonus ? 'bonus' : m.kind !== 'battle' ? 'heroes' : 'quick'];
}

/** The goals a won map still lacks, when the record can tell (see `ListBattle.missing`). */
function missingGoals(
  m: { kind: string; bonus?: BonusDef },
  best: 0 | Stars,
  met: readonly GoalId[] | undefined,
): GoalId[] | undefined {
  if (best === 0 || best === 3) return undefined;
  const all = goalIdsOf(m);
  if (met) {
    const left = all.filter((g) => !met.includes(g));
    return left.length ? left : undefined;
  }
  // A 1-star win met neither goal; a 2-star one saved before goals were kept could be either.
  return best === 1 ? all : undefined;
}

/** The stars earned, and the most the list could give (3 per battle in it). */
export function listTotal(list: readonly ListRegion[]): { got: number; of: number } {
  let got = 0;
  let of = 0;
  for (const r of list)
    for (const b of r.battles) {
      got += b.best;
      of += 3;
    }
  return { got, of };
}

/** Can this map be replayed (won before, and in the list)? */
export function canReplay(content: ListContent, record: BattleRecord, mapId: MapId): boolean {
  return battleList(content, record).some((r) =>
    r.battles.some((b) => b.id === mapId && b.unlocked),
  );
}
