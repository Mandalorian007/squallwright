// The content pack (C6): every unit, ability, upgrade, map, region and deck, as JSON under
// ./data, bundled statically (no fetch) and validated once. `loadContent()` throws a
// `ContentError` naming every bad field rather than handing the rules broken data.

import type { BattleSetup, MapId, UpgradeId } from '../rules/types';
import abilities from './data/abilities.json' with { type: 'json' };
import theEye from './data/maps/drowned-bay/the-eye.json' with { type: 'json' };
import galeCliffsBlowhole from './data/maps/gale-cliffs/blowhole.json' with { type: 'json' };
import galeCliffsHookGully from './data/maps/gale-cliffs/hook-gully.json' with { type: 'json' };
import galeCliffsNeedles from './data/maps/gale-cliffs/needles.json' with { type: 'json' };
import galeCliffsSeaWall from './data/maps/gale-cliffs/sea-wall.json' with { type: 'json' };
import galeCliffsTheLight from './data/maps/gale-cliffs/the-light.json' with { type: 'json' };
import galeCliffsTheLip from './data/maps/gale-cliffs/the-lip.json' with { type: 'json' };
import galeCliffsTheSpit from './data/maps/gale-cliffs/the-spit.json' with { type: 'json' };
import galeCliffsTheStair from './data/maps/gale-cliffs/the-stair.json' with { type: 'json' };
import galeCliffsWindbreak from './data/maps/gale-cliffs/windbreak.json' with { type: 'json' };
import millDam from './data/maps/reedwater/mill-dam.json' with { type: 'json' };
import millrace from './data/maps/reedwater/millrace.json' with { type: 'json' };
import reedbeds from './data/maps/reedwater/reedbeds.json' with { type: 'json' };
import sandbox from './data/maps/reedwater/sandbox.json' with { type: 'json' };
import sluice from './data/maps/reedwater/sluice.json' with { type: 'json' };
import theCut from './data/maps/reedwater/the-cut.json' with { type: 'json' };
import weir from './data/maps/reedwater/weir.json' with { type: 'json' };
import rimeFensBlackIce from './data/maps/rime-fens/black-ice.json' with { type: 'json' };
import rimeFensFloodmeadow from './data/maps/rime-fens/floodmeadow.json' with { type: 'json' };
import rimeFensIceRoad from './data/maps/rime-fens/ice-road.json' with { type: 'json' };
import rimeFensLanternMere from './data/maps/rime-fens/lantern-mere.json' with { type: 'json' };
import rimeFensReedMaze from './data/maps/rime-fens/reed-maze.json' with { type: 'json' };
import rimeFensSkatingPond from './data/maps/rime-fens/skating-pond.json' with { type: 'json' };
import rimeFensStillPool from './data/maps/rime-fens/still-pool.json' with { type: 'json' };
import rimeFensTheRow from './data/maps/rime-fens/the-row.json' with { type: 'json' };
import regions from './data/regions.json' with { type: 'json' };
import text from './data/text.json' with { type: 'json' };
import units from './data/units.json' with { type: 'json' };
import upgrades from './data/upgrades.json' with { type: 'json' };
import { activeLocale, type Locale, localTable, localText } from './locale';
import {
  type ContentPack,
  type ContentText,
  type MapEntry,
  type RawContent,
  STORY_REGION_IDS,
} from './types';
import { validateContent } from './validate';

export type {
  AbilityEntry,
  ContentPack,
  ContentText,
  DailyLabelId,
  DailyText,
  DeckEntry,
  DifficultyText,
  LostReason,
  MapEntry,
  PoolEntry,
  RawContent,
  RecordPage,
  RegionText,
  ScreenText,
  TutorialId,
  UiTagId,
  UiText,
  UnitText,
  UpgradeEntry,
  WeatherText,
  WonReason,
} from './types';
export { STORY_REGION_IDS, TUTORIAL_IDS } from './types';
export { ContentError, validateContent } from './validate';

/**
 * The raw files, each map with its path under data/maps/ for error messages. i18n: with a locale
 * other than English, its overlay is laid over the English words (locale.ts).
 */
export function rawContent(locale: Locale = 'en'): RawContent {
  const en = rawEnglish();
  if (locale === 'en') return en;
  const mapWords = localTable(
    'maps',
    Object.fromEntries(en.maps.map((m) => [(m.data as { id: string }).id, m.data])),
    locale,
  ) as Record<string, unknown>;
  return {
    units: localTable('units', en.units, locale),
    abilities: localTable('abilities', en.abilities, locale),
    upgrades: localTable('upgrades', en.upgrades, locale),
    regions: localTable('regions', en.regions, locale),
    text: localText(en.text, locale),
    maps: en.maps.map((m) => ({ path: m.path, data: mapWords[(m.data as { id: string }).id] })),
  };
}

function rawEnglish(): RawContent {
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
      { path: 'reedwater/mill-dam.json', data: millDam },
      { path: 'reedwater/sandbox.json', data: sandbox },
      { path: 'gale-cliffs/sea-wall.json', data: galeCliffsSeaWall },
      { path: 'gale-cliffs/the-stair.json', data: galeCliffsTheStair },
      { path: 'gale-cliffs/windbreak.json', data: galeCliffsWindbreak },
      { path: 'gale-cliffs/needles.json', data: galeCliffsNeedles },
      { path: 'gale-cliffs/the-light.json', data: galeCliffsTheLight },
      { path: 'gale-cliffs/hook-gully.json', data: galeCliffsHookGully },
      { path: 'gale-cliffs/the-spit.json', data: galeCliffsTheSpit },
      { path: 'gale-cliffs/the-lip.json', data: galeCliffsTheLip },
      { path: 'gale-cliffs/blowhole.json', data: galeCliffsBlowhole },
      { path: 'rime-fens/lantern-mere.json', data: rimeFensLanternMere },
      { path: 'rime-fens/ice-road.json', data: rimeFensIceRoad },
      { path: 'rime-fens/floodmeadow.json', data: rimeFensFloodmeadow },
      { path: 'rime-fens/reed-maze.json', data: rimeFensReedMaze },
      { path: 'rime-fens/black-ice.json', data: rimeFensBlackIce },
      { path: 'rime-fens/skating-pond.json', data: rimeFensSkatingPond },
      { path: 'rime-fens/the-row.json', data: rimeFensTheRow },
      { path: 'rime-fens/still-pool.json', data: rimeFensStillPool },
      { path: 'drowned-bay/the-eye.json', data: theEye },
    ],
  };
}

const cached = new Map<Locale, ContentPack>();

/**
 * The validated content pack, in the page's locale (`activeLocale()`, or the one given). Pass it
 * to `createRules` (it is a `Content`). Validated on the first call and cached; the returned object
 * is shared, so treat it as read-only. Only words differ between locales: the rules never read them.
 */
export function loadContent(locale: Locale = activeLocale()): ContentPack {
  let pack = cached.get(locale);
  if (!pack) {
    pack = validateContent(rawContent(locale), { locale });
    cached.set(locale, pack);
  }
  return pack;
}

/** The map ids the first M1 battle should use: teaches the Bolt and the push without text. */
export const FIRST_MAP: MapId = 'millrace';
/** The dev board with every tile kind and every regular Drowned. */
export const SANDBOX_MAP: MapId = 'sandbox';

/**
 * The hearts a battle with no run behind it starts with (D-032). Content may not import rule
 * values, so this mirrors `GLASS_MAX` in src/rules/run.ts; a content test pins the two together.
 */
export const DEFAULT_GLASS_MAX = 10;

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
  const glassMax = opts.glassMax ?? DEFAULT_GLASS_MAX;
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

/**
 * One result-screen flavor line, picked by seed (the same seed always gives the same line).
 * `kind`: 'clean' for a win with no house hit, 'won' for any other win, 'lost' for a loss.
 */
export function resultLine(
  text: Pick<ContentText, 'results'>,
  kind: keyof ContentText['results'],
  seed: string,
): string {
  const lines = text.results[kind];
  // FNV-1a over the seed's UTF-16 units: stable everywhere, no Math.random.
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193);
  return lines[(h >>> 0) % lines.length] ?? '';
}

/** Region bosses, one record page each. The page after them is the final's. */
const REGION_PAGES = STORY_REGION_IDS.length - 1;

/** A record page by how many region bosses the run has beaten (1 → the first page). */
export function recordPage(text: Pick<ContentText, 'records'>, bossesBeaten: number) {
  const pages = text.records;
  const n = Math.min(pages.length, REGION_PAGES);
  return pages[Math.min(Math.max(bossesBeaten, 1), n) - 1] ?? null;
}

/** The last record page, found when the Engine breaks (after the three region pages). */
export function finalPage(text: Pick<ContentText, 'records'>) {
  return text.records[REGION_PAGES] ?? null;
}
