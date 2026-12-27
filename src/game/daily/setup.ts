// The Daily Squall's setup (D-014): one seeded battle per UTC day, the same for everyone, made
// locally from the date with no network. Pure: rules and content in, a `BattleSetup` out.
//
// Everything is drawn from `dailySeed(date)` (rules/rng.ts), one forked stream per choice, so
// adding a draw to one never shifts another:
//   map      the maps of every region's pool but the first region's (DAILY_SKIPS_REGION), dealt
//            in a shuffled cycle: no map comes up twice until every map has had its day, and a
//            cycle never opens with the map that closed the last one;
//   loadout  two wrights each bring one upgrade (one per wright, never two for the same one);
//   weather  the day's weather: one extra card of a kind already in the map's deck (never Calm).
// The battle's own seed is `<dailySeed>/battle`. The content and these rules are part of the
// seed's meaning: changing either changes past days, so bump the `v1` in `dailySeed` then.

import { FIRST_REGION, WRIGHT_IDS } from '../../content/registry';
import { createRng, dailySeed, fork, nextInt, pick, type RngState, shuffle } from '../../rules/rng';
import type {
  BattleSetup,
  Content,
  MapDef,
  MapId,
  UpgradeId,
  WeatherKind,
  WrightId,
} from '../../rules/types';
import { dayIndex, isDateKey, squallNumber } from './date';

/**
 * The region a run's first battle (and the tutorial) is drawn from (scenes/flow.ts FIRST_REGION).
 * The squall never falls there, so it never looks like the battle a player just met in a run
 * (critic, launch1: Daily Squall #3 was the run's Reedwater battle 1 again).
 */
export const DAILY_SKIPS_REGION: string = FIRST_REGION;

/** Storm-glass for the squall: a full glass, as at the start of a run. */
export const DAILY_GLASS = 7;

export interface DailySetup {
  /** The UTC date, 'YYYY-MM-DD'. */
  date: string;
  /** Squall number (#1 on the first day). */
  number: number;
  /** `dailySeed(date)`. */
  seed: string;
  mapId: MapId;
  mapName: string;
  /** The map's one-line description, if it has one. */
  blurb: string | null;
  regionId: string;
  /** Upgrades the squad brings today, in wright order (wren, osric, hesper). */
  upgrades: UpgradeId[];
  /** The day's weather: one extra card of this kind in the Almanac deck. */
  weather: WeatherKind;
  /** Everything `newBattle` takes. */
  battle: BattleSetup;
}

const WRIGHTS: readonly WrightId[] = WRIGHT_IDS;
const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The maps the squall can fall on: every region's map pool (never a boss map) but the first
 * region's, regular battles with a turn limit only, sorted by id so content order never changes
 * a day. Falls back to every region if that would leave nothing (a trimmed content pack).
 */
export function dailyMapPool(content: Content): MapId[] {
  const pool = mapsOf(content, (r) => r !== DAILY_SKIPS_REGION);
  return pool.length > 0 ? pool : mapsOf(content, () => true);
}

function mapsOf(content: Content, keep: (region: string) => boolean): MapId[] {
  const ids = new Set<MapId>();
  for (const r of Object.values(content.regions)) {
    if (!keep(r.id)) continue;
    for (const id of r.mapPool) {
      const m = content.maps[id];
      if (m && m.kind === 'battle' && m.turnLimit > 0) ids.add(id);
    }
  }
  return [...ids].sort(byId);
}

function cycleOrder(pool: readonly MapId[], cycle: number): MapId[] {
  // v2: the pool lost the first region (launch1), so the cycle's deal is a new one. v3: regions2
  // grew the Gale Cliffs and Rime Fens pools (8 and 7 maps).
  return shuffle(createRng(`squallwright-daily:v3:cycle:${cycle}`), pool.slice());
}

/** The map for a date: day `i` of its cycle, in the cycle's shuffled order. */
export function dailyMapId(content: Content, date: string): MapId {
  const pool = dailyMapPool(content);
  if (pool.length === 0) throw new RangeError('daily: no map in any region pool');
  const day = dayIndex(date);
  const n = pool.length;
  const cycle = Math.floor(day / n);
  const i = day - cycle * n;
  const order = cycleOrder(pool, cycle);
  // No repeat across the seam: if this cycle would open with yesterday's map, swap its first two.
  if (n > 1) {
    const last = cycleOrder(pool, cycle - 1)[n - 1];
    if (order[0] === last) [order[0], order[1]] = [order[1] as MapId, order[0] as MapId];
  }
  return order[i] as MapId;
}

function loadout(content: Content, rng: RngState): UpgradeId[] {
  const byWright = new Map<WrightId, UpgradeId[]>();
  for (const id of (Object.keys(content.upgrades) as UpgradeId[]).sort(byId)) {
    const w = content.upgrades[id]?.wright;
    if (w) byWright.set(w, [...(byWright.get(w) ?? []), id]);
  }
  const armed = WRIGHTS.filter((w) => (byWright.get(w)?.length ?? 0) > 0);
  if (armed.length === 0) return [];
  // One wright goes without; the others bring one upgrade each.
  const without = armed.length > 1 ? (armed[nextInt(rng, 0, armed.length - 1)] as WrightId) : null;
  const out: UpgradeId[] = [];
  for (const w of armed) if (w !== without) out.push(pick(rng, byWright.get(w) ?? []));
  return out;
}

/** The squall for a UTC date. Same date, same squall, on every device. */
export function dailySetup(content: Content, date: string): DailySetup {
  if (!isDateKey(date)) throw new RangeError(`daily: not a date: ${date}`);
  const seed = dailySeed(date);
  const root = createRng(seed);
  const mapId = dailyMapId(content, date);
  const map = content.maps[mapId] as MapDef;
  const region = content.regions[map.region];
  const baseDeck = map.deck ?? region?.deck ?? [];
  const enemyPool = map.enemyPool ?? region?.enemyPool ?? [];

  const kinds = [...new Set(baseDeck.map((e) => e.kind))].filter((k) => k !== 'calm').sort(byId);
  const weather: WeatherKind = kinds.length ? pick(fork(root, 'weather'), kinds) : 'calm';
  const deck = baseDeck.map((e) => (e.kind === weather ? { ...e, count: e.count + 1 } : { ...e }));
  if (!deck.some((e) => e.kind === weather)) deck.push({ kind: weather, count: 1 });

  const upgrades = loadout(content, fork(root, 'loadout'));
  return {
    date,
    number: squallNumber(date),
    seed,
    mapId,
    mapName: map.name,
    blurb: map.blurb ?? null,
    regionId: map.region,
    upgrades,
    weather,
    battle: {
      map,
      seed: `${seed}/battle`,
      glass: DAILY_GLASS,
      glassMax: DAILY_GLASS,
      upgrades: upgrades.slice(),
      deck,
      enemyPool: enemyPool.map((e) => ({ ...e })),
    },
  };
}
