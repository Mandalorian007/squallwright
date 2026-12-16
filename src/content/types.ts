// Content extras that sit beside the C6 contract (`Content` in src/rules/types.ts) without changing
// it. A `ContentPack` is a `Content`, so it can be handed to `createRules` as is; the extra fields
// are optional reading for the scene, the HUD and the dev scenes.

import type {
  AbilityId,
  Content,
  MapDef,
  MapId,
  UnitDefId,
  UpgradeId,
  WeatherKind,
} from '../rules/types';

export interface PoolEntry {
  def: UnitDefId;
  weight: number;
}

export interface DeckEntry {
  kind: WeatherKind;
  count: number;
}

/** A map as stored in `data/maps/<region>/<id>.json`: a `MapDef` plus authoring fields. */
export interface MapEntry extends MapDef {
  /** Player-facing one-liner for the battle banner. */
  blurb: string;
  /** Designer note: what the layout teaches. Not shown to players. */
  teaches: string;
  /** This battle's spawn table. Overrides the region's `enemyPool` (pass as BattleSetup.enemyPool). */
  enemyPool?: PoolEntry[];
  /** This battle's Almanac deck. Overrides the region's `deck` (pass as BattleSetup.deck). */
  deck?: DeckEntry[];
  /** Dev boards (the sandbox): never in a region's map pool. */
  dev?: boolean;
}

/** Player-facing copy for a unit card or inspect panel. */
export interface UnitText {
  fullName: string;
  title: string;
  lore: string;
  /** How to beat it (Drowned) or how to use it (wrights). */
  tip: string;
}

/** Player-facing copy for an Almanac card. */
export interface WeatherText {
  name: string;
  text: string;
  tip: string;
}

export interface ContentText {
  units: Record<UnitDefId, UnitText>;
  weather: Record<WeatherKind, WeatherText>;
}

/** Everything `loadContent()` returns. Assignable to `Content`. */
export interface ContentPack extends Content {
  maps: Record<MapId, MapEntry>;
  text: ContentText;
}

/** The raw JSON before validation. `maps` keeps each file's path for error messages. */
export interface RawContent {
  units: unknown;
  abilities: unknown;
  upgrades: unknown;
  regions: unknown;
  text: unknown;
  maps: { path: string; data: unknown }[];
}

export const ABILITY_IDS: readonly AbilityId[] = ['bolt', 'gust', 'draft', 'rime'];
export const UPGRADE_IDS: readonly UpgradeId[] = [
  'arc',
  'grounded',
  'headwind',
  'crosswind',
  'shatter',
  'glacier',
];
export const WEATHER_KINDS: readonly WeatherKind[] = [
  'rain',
  'gust',
  'frost',
  'squall',
  'fog',
  'calm',
];
export const WRIGHT_IDS = ['wren', 'osric', 'hesper'] as const;
