// Content extras that sit beside the C6 contract (`Content` in src/rules/types.ts) without changing
// it. A `ContentPack` is a `Content`, so it can be handed to `createRules` as is; the extra fields
// are optional reading for the scene, the HUD and the dev scenes.

import type {
  AbilityDef,
  AbilityId,
  BattleResult,
  Content,
  DifficultyId,
  MapDef,
  MapId,
  RegionId,
  UnitDefId,
  UpgradeDef,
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

/** An ability as stored in abilities.json: the rules' `AbilityDef` plus HUD copy. */
export interface AbilityEntry extends AbilityDef {
  /** 3–6 words for the phone ability button, no full stop ("Bolt a tile and its water"). */
  action: string;
  /** One plain sentence: what it does, shorter than `text` (the inspect card on a phone). */
  effect: string;
}

/** An upgrade as stored in upgrades.json: the rules' `UpgradeDef` plus upgrade-screen copy. */
export interface UpgradeEntry extends UpgradeDef {
  /** One line for the upgrade screen, naming the wright ("Osric's Gust pushes two tiles…"). */
  effect: string;
}

/** A heading and the one line under it, for a between-battles screen. */
export interface ScreenText {
  title: string;
  note: string;
}

/** A page from the guild's records, dropped by a region boss (design.md "Story beats"). */
export interface RecordPage {
  title: string;
  /** Paragraphs, 40–60 words in all (one phone screen). */
  body: string[];
  /** Who wrote it, as a record would sign it. */
  hand: string;
}

/** A region's words for the run's valley map (text.regions[id]). */
export interface RegionText {
  /** Two sentences at most. */
  intro: string;
  /** Who waits at the end of it: the region boss, or the final for the Bay. A label. */
  boss?: string;
  /** Where its label sits on the valley map, in the map's 100×64 box. */
  at?: { x: number; y: number };
}

export type WonReason = Extract<BattleResult, { outcome: 'won' }>['reason'];
export type LostReason = Extract<BattleResult, { outcome: 'lost' }>['reason'];

/**
 * The tutorial's cue ids, one line of help each (D-014: one line on screen at a time). D-032: five
 * cues teach the casual rules. Each maps onto the tutorial's own cue id (`selectWright` is `select`).
 */
export const TUTORIAL_IDS = [
  'selectWright',
  'move',
  'ability',
  'intents',
  'endTurn',
  // onboard13: lessons 2 and 3 (Osric's throw, Hesper's lance).
  'throwPick',
  'throwAim',
  'lancePick',
  'lanceAim',
] as const;
export type TutorialId = (typeof TUTORIAL_IDS)[number];

/** The "How to play" cards (clarity): reachable from the title and the pause panel. */
export interface HowToText {
  title: string;
  cards: { title: string; text: string }[];
}

/** The four regions of a run, the Bay last (rules R-14): src/content/registry.ts. */
export { STORY_REGION_IDS } from './registry';

export const DAILY_LABEL_IDS = [
  'turns',
  'glass',
  'houses',
  'kills',
  'streak',
  'best',
  'attempts',
  'lostOn',
] as const;
export type DailyLabelId = (typeof DAILY_LABEL_IDS)[number];

/** The inspect panel's tag chips for the Drowned's special rules (hud4). */
export const UI_TAG_IDS = ['conducts', 'chain', 'frost', 'still'] as const;
export type UiTagId = (typeof UI_TAG_IDS)[number];

/** HUD words that belong to no unit or card (hud4). Optional: the HUD has fallbacks. */
export interface UiText {
  /** End turn's accessible name while it reads Skip (playback) or Confirm (armed). */
  endTurn: { skip: string; confirm: string };
  /** A chip's label (a few words) and what it means (one short sentence). */
  tags: Record<UiTagId, { label: string; tip: string }>;
  /**
   * The idle nudge (ui/idle.ts), written for a finger; a mouse reads "Click". `act`: a wright
   * can still act. `end`: they are all done. One or two short sentences, 12 words at most.
   */
  idle?: { act: string; end: string };
}

/**
 * difficulty20: the level picker at a new run and the Settings row. The numbers behind each
 * level are in src/rules/difficulty.ts; these words stay qualitative so they never go stale.
 */
export interface DifficultyText {
  /** The picker's heading ("How stormy?"). */
  title: string;
  /** The picker's line under the heading. */
  note: string;
  /** The Settings row's label. */
  label: string;
  /** The Settings row's note: when a change takes effect. */
  change: string;
  /** polish32: the same once the run's three heroes have all joined (no "once all three…"). */
  changeNow: string;
  /** The picker's way back to the title. */
  back: string;
  /** Each level's name (a label) and one line (copy, one phone line or two). */
  levels: Record<DifficultyId, { name: string; line: string }>;
}

export interface DailyText {
  /** "Daily Squall". */
  title: string;
  /** The line under the title. */
  note: string;
  /** Result card labels (short, no full stop). */
  labels: Record<DailyLabelId, string>;
  /** Result card outcome, two or three words, by the battle's end reason. */
  outcomes: Record<WonReason | LostReason, string>;
  /**
   * Streak lines. `many` and `won` carry `{n}` for the count (2 or more): replace it, e.g.
   * `text.daily.streak.many.replace('{n}', String(n))`.
   */
  streak: {
    none: string;
    one: string;
    many: string;
    won: string;
    /** fix23a: today's best try was lost. A played day still counts, but the line never cheers. */
    lostOne: string;
    lostMany: string;
  };
  /** Button: copy the share text. */
  share: string;
  /** Shown after a copy. */
  copied: string;
  /** Shown when no copy route worked and the text is selected instead. */
  manual: string;
  /** Button: play today's squall again. */
  retry: string;
  /** Today is finished. */
  done: string;
}

/**
 * levels21: the title's Battles list (replay a won battle for stars) and the replay's result
 * buttons. Labels have no full stop; `note` and `empty` are sentences.
 */
export interface LevelsText {
  /** The list's heading and the title's button: "Battles". */
  title: string;
  /** One line under the heading. */
  note: string;
  /** Shown when nothing has been won yet. */
  empty: string;
  /** A battle not yet won. */
  locked: string;
  /** The tag on a boss battle. */
  boss: string;
  /** "Best" before the best stars on a replay's result. */
  best: string;
  /** A replay that beat the record. */
  newBest: string;
  /** The replay result's first button: play it again. */
  replay: string;
  /** flow23: the first button on a win short of three stars: "Replay for ★★★". */
  replayFor: string;
  /** flow23: its spoken name ("Replay for three stars"). */
  replayForAria: string;
  /** The replay result's second button: back to the list. */
  back: string;
  /** Close the list. */
  done: string;
  /** The stars' spoken name ("12 of 57 stars" reads "Stars: 12 of 57"). */
  stars: string;
}

export const LEVELS_TEXT_KEYS = [
  'title',
  'note',
  'empty',
  'locked',
  'boss',
  'best',
  'newBest',
  'replay',
  'replayFor',
  'replayForAria',
  'back',
  'done',
  'stars',
] as const satisfies readonly (keyof LevelsText)[];

/**
 * records21: the title's Records page (lifetime counts and the achievement list). Labels have no
 * full stop; `note` and each `achievements` how-to line are sentences.
 */
export interface LifetimeText {
  /** The page's heading and the title's button: "Records". */
  title: string;
  /** One line under the heading. */
  note: string;
  statsHeading: string;
  achievementsHeading: string;
  /** An achievement's state, earned or not. */
  earned: string;
  notYet: string;
  /** Close the page. */
  done: string;
  /** Each count's label. */
  stats: Record<(typeof LIFETIME_STAT_KEYS)[number], string>;
  /** One how-to line per hub achievement id (stormwatch/rewards.ts `ACHIEVEMENTS`). */
  achievements: Record<string, string>;
}

export const LIFETIME_TEXT_KEYS = [
  'title',
  'note',
  'statsHeading',
  'achievementsHeading',
  'earned',
  'notYet',
  'done',
  'stats',
  'achievements',
] as const satisfies readonly (keyof LifetimeText)[];

export const LIFETIME_STAT_KEYS = [
  'runsStarted',
  'runsWon',
  'battlesWon',
  'bossesBeaten',
  'drownedBeaten',
  'bestStreak',
  'stars',
] as const;

export interface ContentText {
  units: Record<UnitDefId, UnitText>;
  weather: Record<WeatherKind, WeatherText>;
  /** Region intros, two sentences at most, by region id (every region in regions.json has one). */
  regions: Record<RegionId, RegionText>;
  /**
   * The guild's records, in the order they are found: the first region boss beaten drops page 0,
   * the second page 1, the third page 2. Regions are played in any order, so the pages are not
   * tied to a region, and the story reads right on every route. Page 3, the last, is the final's:
   * found when the Engine breaks (`finalPage`). Use `recordPage` for the region pages.
   */
  records: RecordPage[];
  run: {
    /** The run-won epilogue, as paragraphs. */
    epilogue: string[];
    /** The run-won heading. */
    won: string;
    /** The run-lost heading. */
    lostTitle: string;
    /** The run-lost line, by reason. */
    lost: Record<LostReason, string>;
    /** The line under it, leading to a new run. */
    again: string;
  };
  /**
   * Between-battle screen headings, only the ones the run flow shows: the record page's eyebrow,
   * the core screen's heading and note, and the mend card's name (D-020). The mend card counts
   * its own marks from the run, so it has no note to go stale.
   */
  screens: { record: { title: string }; upgrade: ScreenText; mend: { title: string } };
  /**
   * Result screen flavor, 6 or more lines each; the game picks one by seed. `clean`: won with no
   * house hit. `won`: won with a house hit. `lost`: the battle was lost.
   */
  results: Record<'clean' | 'won' | 'lost', string[]>;
  /** Tutorial cues: one sentence each, 12 words and 75 characters at most (two phone lines). */
  tutorial: Record<TutorialId, string>;
  /** "How to play": one screen of about six rows, each a heading and one or two sentences. */
  howto: HowToText;
  daily: DailyText;
  difficulty: DifficultyText;
  /** HUD words (hud4): the boss tag chips and End turn's spoken names. */
  ui?: UiText;
  /** levels21: the Battles list and the replay's result buttons. */
  levels?: LevelsText;
  /** records21: the title's Records page. */
  lifetime?: LifetimeText;
}

/** Everything `loadContent()` returns. Assignable to `Content`. */
export interface ContentPack extends Content {
  abilities: Record<AbilityId, AbilityEntry>;
  upgrades: Record<UpgradeId, UpgradeEntry>;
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

export const DIFFICULTY_LEVELS: readonly DifficultyId[] = ['calm', 'squall', 'tempest'];
export const ABILITY_IDS: readonly AbilityId[] = ['bolt', 'gust', 'draft', 'rime'];
export const UPGRADE_IDS: readonly UpgradeId[] = [
  'arc',
  'grounded',
  'headwind',
  'crosswind',
  'splinter',
  'glacier',
  'insulate',
  'gale',
  'hoarfrost',
];
export { WEATHER_KINDS, WRIGHT_IDS } from './registry';
