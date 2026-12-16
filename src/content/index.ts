// The content pack (C6): every unit, ability, upgrade, map, region and deck, as JSON under
// ./data, bundled statically (no fetch) and validated once. `loadContent()` throws a
// `ContentError` naming every bad field rather than handing the rules broken data.

import type { BattleSetup, MapId, UpgradeId } from '../rules/types';
import abilities from './data/abilities.json';
import millrace from './data/maps/reedwater/millrace.json';
import reedbeds from './data/maps/reedwater/reedbeds.json';
import sandbox from './data/maps/reedwater/sandbox.json';
import sluice from './data/maps/reedwater/sluice.json';
import theCut from './data/maps/reedwater/the-cut.json';
import theEye from './data/maps/reedwater/the-eye.json';
import weir from './data/maps/reedwater/weir.json';
import regions from './data/regions.json';
import text from './data/text.json';
import units from './data/units.json';
import upgrades from './data/upgrades.json';
import type { ContentPack, MapEntry, RawContent } from './types';
import { validateContent } from './validate';

export type {
  ContentPack,
  ContentText,
  DeckEntry,
  MapEntry,
  PoolEntry,
  RawContent,
  UnitText,
  WeatherText,
} from './types';
export { ContentError, validateContent } from './validate';

/** The raw files, each map with its path under data/maps/ for error messages. */
export function rawContent(): RawContent {
  return {
    units,
    abilities,
    upgrades,
    regions,
    text,
    maps: [
      { path: 'reedwater/millrace.json', data: millrace },
      { path: 'reedwater/reedbeds.json', data: reedbeds },
      { path: 'reedwater/sluice.json', data: sluice },
      { path: 'reedwater/the-cut.json', data: theCut },
      { path: 'reedwater/weir.json', data: weir },
      { path: 'reedwater/the-eye.json', data: theEye },
      { path: 'reedwater/sandbox.json', data: sandbox },
    ],
  };
}

let cached: ContentPack | null = null;

/**
 * The validated content pack. Pass it to `createRules` (it is a `Content`). Validated on the first
 * call and cached; the returned object is shared, so treat it as read-only.
 */
export function loadContent(): ContentPack {
  cached ??= validateContent(rawContent());
  return cached;
}

/** The map ids the first M1 battle should use: teaches the Bolt and the push without text. */
export const FIRST_MAP: MapId = 'millrace';
/** The dev board with every tile kind and every regular Drowned. */
export const SANDBOX_MAP: MapId = 'sandbox';

/**
 * A `BattleSetup` for one map, with the map's own spawn table and Almanac deck (when it has them)
 * passed as overrides. The region's pool and deck apply otherwise.
 */
export function setupForMap(
  content: ContentPack,
  mapId: MapId,
  opts: { seed: string; glass?: number; glassMax?: number; upgrades?: UpgradeId[] },
): BattleSetup {
  const map = content.maps[mapId];
  if (!map) throw new RangeError(`No map "${mapId}"`);
  const glassMax = opts.glassMax ?? 7;
  return {
    map,
    seed: opts.seed,
    glass: opts.glass ?? glassMax,
    glassMax,
    upgrades: opts.upgrades ?? [],
    ...(map.deck ? { deck: map.deck } : {}),
    ...(map.enemyPool ? { enemyPool: map.enemyPool } : {}),
  };
}

export interface MapStats {
  id: MapId;
  houses: number;
  water: number;
  wet: number;
  ice: number;
  chasm: number;
  /** Rock and mountain together (same rules, P-14). */
  rock: number;
  ground: number;
  deploy: number;
  spawnZone: number;
  drowned: number;
  /** Total marks over the battle (boss maps: the listed entries only). */
  spawns: number;
}

/** Tile counts and the like for one map, for keeping the maps distinct. */
export function mapStats(map: MapEntry): MapStats {
  const all = map.rows.join('');
  const count = (codes: string): number => [...all].filter((ch) => codes.includes(ch)).length;
  return {
    id: map.id,
    houses: count('h'),
    water: count('w'),
    wet: count('d'),
    ice: count('i'),
    chasm: count('c'),
    rock: count('rM'),
    ground: count('g'),
    deploy: map.deploy.length,
    spawnZone: map.spawnZone.length,
    drowned: map.units.length,
    spawns: map.spawnSchedule.reduce((a, b) => a + b, 0),
  };
}
