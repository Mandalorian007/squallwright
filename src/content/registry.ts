/**
 * The identity registry (wave 19): the one table of who the heroes are, which regions a run
 * crosses and what each weather card is called, for every part of the game that keys off an id.
 * Game rules live in the JSON (units.json, abilities.json, regions.json); this file holds the
 * identity the code needs beside them: colours, names, glyph and sound keys, bot and story order,
 * music and hub ids.
 *
 * Adding a hero or a region starts here (docs/cookbook.md). Each table is `satisfies
 * Record<Id, …>`, so a new id in the contract (rules/types.ts) that is missing here fails tsc.
 *
 * A content file (boundary rule 4): imports only src/content/ and src/rules/types.ts.
 */
import {
  type AbilityId,
  type RegionId,
  WEATHER_KINDS,
  type WeatherKind,
  WRIGHT_IDS,
  type WrightId,
} from '../rules/types';
import units from './data/units.json' with { type: 'json' };

export { WEATHER_KINDS, WRIGHT_IDS };

// ---------------------------------------------------------------------------------------------
// Heroes
// ---------------------------------------------------------------------------------------------

export interface HeroEntry {
  /**
   * The name on every card, bark and story line: read from units.json (the one place it is set;
   * `node scripts/rename-hero.mjs` renames a hero in every word file at once).
   */
  readonly name: string;
  /** The ability the hero is taught with and the tutorial's `{ability}` word. */
  readonly ability: AbilityId;
  /** The tutorial lesson (battle) that teaches this hero (1 = the opening battle). */
  readonly lesson: number;
  /**
   * The identity colours (D-023, D-032; materials, never lights):
   * - `base`: the world palette's colour (game/palette.ts BASE_PALETTE), the 3D rings and marks;
   * - `ui`: the HUD's brighter colour (hud-tokens `--sc-<id>`, the look's palette, portraits);
   * - `pale`: the pale identity stripe (the run's roster chips, the model trims).
   */
  readonly color: { readonly base: string; readonly ui: string; readonly pale: string };
  /**
   * The board's ready-frame strength, 1 by default (calm15: yellow is the brightest hue at any
   * level, so Wren's frame sits a step down to match the others in weight).
   */
  readonly ready?: number;
}

/**
 * The unit whose model a unit borrows (change27): units.json `looksLike`, for a new Drowned
 * variant made from numbers alone ("a tougher beetle"). A unit with no `looksLike` is its own
 * model. Render's `unitKindOf` reads this, so a variant never draws as nothing.
 */
export function looksLike(def: string): string {
  const u = (units as Record<string, { looksLike?: string }>)[def];
  return u?.looksLike ?? def;
}

/** The heroes, in roster, bot and story order (the order of WRIGHT_IDS). */
export const HEROES = {
  wren: {
    name: units.wren.name,
    ability: 'bolt',
    lesson: 1,
    color: { base: '#ffcf33', ui: '#ffd23f', pale: '#f2d98c' },
    ready: 0.6,
  },
  osric: {
    name: units.osric.name,
    ability: 'gust',
    lesson: 2,
    color: { base: '#38d39f', ui: '#3ee6a8', pale: '#cfeee2' },
  },
  hesper: {
    name: units.hesper.name,
    ability: 'rime',
    lesson: 3,
    color: { base: '#5ab8ff', ui: '#62c2ff', pale: '#a8e1ff' },
  },
} as const satisfies Readonly<Record<WrightId, HeroEntry>>;

/** The first hero: the one who opens the tutorial alone (R-14 growParty) and the HUD's default. */
export const FIRST_HERO: WrightId = WRIGHT_IDS[0];

export function isHero(id: unknown): id is WrightId {
  return typeof id === 'string' && (WRIGHT_IDS as readonly string[]).includes(id);
}

/** The hero whose signature ability this is (barks: Gust's slam, Rime's freeze). */
export function heroOf(ability: AbilityId): WrightId | undefined {
  return WRIGHT_IDS.find((id) => HEROES[id].ability === ability);
}

/** One field of every hero, keyed by id: `heroMap((h) => h.color.ui)`. */
export function heroMap<T>(pick: (h: HeroEntry, id: WrightId) => T): Record<WrightId, T> {
  return Object.fromEntries(WRIGHT_IDS.map((id) => [id, pick(HEROES[id], id)])) as Record<
    WrightId,
    T
  >;
}

/**
 * The per-hero CSS rules a stylesheet needs, one per hero: `heroCss('.sw-bark[data-who="$"]',
 * '--sc-hero: var(--sc-$, $ui);')`. `$` is the hero id, `$ui` its UI colour, `$n` its index.
 */
export function heroCss(selector: string, body: string): string {
  return WRIGHT_IDS.map((id, n) => {
    const fill = (s: string) =>
      s.replaceAll('$ui', HEROES[id].color.ui).replaceAll('$n', String(n)).replaceAll('$', id);
    return `${fill(selector)} { ${fill(body)} }`;
  }).join('\n');
}

// ---------------------------------------------------------------------------------------------
// Regions
// ---------------------------------------------------------------------------------------------

/** The four story regions, the Bay last (rules R-14). Each needs an intro in text.regions. */
export const STORY_REGION_IDS = ['reedwater', 'gale-cliffs', 'rime-fens', 'drowned-bay'] as const;
export type StoryRegionId = (typeof STORY_REGION_IDS)[number];

export interface RegionEntry {
  /** The music theme the region's battles play (audio/score.ts THEME_IDS). */
  readonly theme: string;
  /** The theme of its boss battle. */
  readonly bossTheme: string;
  /**
   * The boss UNIT def of its boss map, as the hub manifest checks it (`plausible`; never the map
   * id: the Engine phase still reports `maelstrom`). Pinned to the content by payload.test.ts.
   */
  readonly hubBoss: string;
  /** The hub achievement for felling that boss (stormwatch/fake.ts mirrors the hub), if any. */
  readonly achievement: { readonly id: string; readonly title: string } | null;
  /**
   * Where the balance bot takes the region (game/controller/bot.ts), lowest first; null for the
   * finale, which the rules only offer once the rest are done.
   */
  readonly botOrder: number | null;
}

export const REGIONS = {
  reedwater: {
    theme: 'reedwater',
    bossTheme: 'dredger',
    hubBoss: 'dredger',
    achievement: { id: 'reedwater', title: 'Reedwater Held' },
    botOrder: 0,
  },
  'gale-cliffs': {
    theme: 'gale-cliffs',
    bossTheme: 'anchor',
    hubBoss: 'anchor',
    achievement: { id: 'gale_cliffs', title: 'The Cliffs Stand' },
    botOrder: 1,
  },
  'rime-fens': {
    theme: 'rime-fens',
    bossTheme: 'choir',
    hubBoss: 'singer',
    achievement: { id: 'rime_fens', title: 'Lanterns Relit' },
    botOrder: 2,
  },
  'drowned-bay': {
    theme: 'drowned-bay',
    bossTheme: 'maelstrom',
    hubBoss: 'maelstrom',
    achievement: null,
    botOrder: null,
  },
} as const satisfies Readonly<Record<StoryRegionId, RegionEntry>>;

/** The opening region: the tutorial run, the eased peek, the run's first offer (D-022). */
export const FIRST_REGION: StoryRegionId = STORY_REGION_IDS[0];

/** The finale region: never offered until the rest are done; its boss ends the run. */
export const FINAL_REGION: StoryRegionId = STORY_REGION_IDS[STORY_REGION_IDS.length - 1];

export function regionEntry(id: RegionId | null | undefined): RegionEntry | undefined {
  return id && Object.hasOwn(REGIONS, id) ? REGIONS[id as StoryRegionId] : undefined;
}

/** One field of every story region, keyed by id. */
export function regionMap<T>(
  pick: (r: RegionEntry, id: StoryRegionId) => T,
): Record<StoryRegionId, T> {
  return Object.fromEntries(STORY_REGION_IDS.map((id) => [id, pick(REGIONS[id], id)])) as Record<
    StoryRegionId,
    T
  >;
}

// ---------------------------------------------------------------------------------------------
// Weather
// ---------------------------------------------------------------------------------------------

export interface WeatherEntry {
  /** The player-facing name (the "Now: …" flash; text.json `weather.*.name` where it has one). */
  readonly label: string;
  /** The glyph (ui/glyphs.ts IconName). */
  readonly icon: string;
  /** The sound the card's arrival plays (audio/bank.ts). */
  readonly stinger: string;
}

export const WEATHER = {
  rain: { label: 'Rain', icon: 'rain', stinger: 'weather.rain' },
  gust: { label: 'Wind', icon: 'gust', stinger: 'weather.gust' },
  frost: { label: 'Frost', icon: 'frost', stinger: 'weather.frost' },
  squall: { label: 'Squall', icon: 'squall', stinger: 'thunder.far.a' },
  fog: { label: 'Fog', icon: 'fog', stinger: 'weather.fog' },
  calm: { label: 'Calm', icon: 'calm', stinger: 'weather.calm' },
} as const satisfies Readonly<Record<WeatherKind, WeatherEntry>>;
