// Squallwright rules contract (C1 in docs/architecture.md). PM-owned once accepted.
//
// Everything here is plain, JSON-serialisable data: no classes, no Map/Set, no undefined-valued
// keys that matter (absent optional keys are fine), no functions in state. structuredClone of any
// GameState is cheap (an 8x8 board, at most ~20 units).
//
// The exact behaviour behind every type is in docs/rules.md; section numbers (R-x.y) point there.

import type { RngState } from './rng';

export type { RngState } from './rng';
/** Player-facing rule numbers (D-082): constants only, here so content can read them. */
export {
  BOLT_SHOCK,
  BUMP_DROWNED,
  BUMP_HERO,
  GROUNDED_REACH,
  HEADWIND_IMPACT,
  SHATTER_BONUS,
  SPAWN_BLOCK_DAMAGE,
  SQUALL_DAMAGE,
} from './tuning';

// ---------------------------------------------------------------------------------------------
// Geometry (R-1)
// ---------------------------------------------------------------------------------------------

/** Board coordinate. x = column (0 = west/left in the map listing), y = row (0 = north/top). */
export interface Coord {
  x: number;
  y: number;
}

/** N = (0,-1), E = (1,0), S = (0,1), W = (-1,0). Canonical iteration order is N, E, S, W. */
export type Dir = 'N' | 'E' | 'S' | 'W';

// ---------------------------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------------------------

/** Unit instance id, unique within a battle. Wrights are always 'wren', 'osric', 'hesper'. */
export type UnitId = string;
/**
 * The wrights, in roster order (wave 19 registry: the one hero list; src/content/registry.ts
 * holds their identity). The union is the same three members it always was.
 */
export const WRIGHT_IDS = ['wren', 'osric', 'hesper'] as const;
export type WrightId = (typeof WRIGHT_IDS)[number];

/** Content ids. Strings so content can grow without a contract change. */
export type UnitDefId = string; // 'wren' | 'osric' | 'hesper' | 'beetle' | 'spitter' | ...
export type AbilityId = 'bolt' | 'gust' | 'draft' | 'rime';
export type UpgradeId =
  | 'arc'
  | 'grounded'
  | 'headwind'
  | 'crosswind'
  | 'splinter'
  | 'glacier'
  // unlocks21: the extra upgrades, in a run's pool only once unlocked by stars (`RunState.extras`).
  | 'insulate'
  | 'gale'
  | 'hoarfrost';
export type MapId = string;
export type RegionId = string; // 'reedwater' | 'gale-cliffs' | 'rime-fens' | 'drowned-bay'

// ---------------------------------------------------------------------------------------------
// Tiles (R-2)
// ---------------------------------------------------------------------------------------------

/** Wet ground is `ground` with `wet > 0`. A Maelstrom mouth is a boss footprint, not a tile kind. */
export type TileKind = 'ground' | 'water' | 'ice' | 'chasm' | 'rock' | 'mountain' | 'house';

export interface Tile {
  kind: TileKind;
  /** Ground only: your turns of wetness left (R-2.3). 0 = dry. Always 0 for other kinds. */
  wet: number;
  /** House only: times this house has been hit this battle (each hit cost 1 glass). */
  hits: number;
}

// ---------------------------------------------------------------------------------------------
// Units (R-3)
// ---------------------------------------------------------------------------------------------

export type Side = 'wright' | 'drowned';

export interface Unit {
  id: UnitId;
  def: UnitDefId;
  side: Side;
  /** Top-left tile of the footprint. */
  x: number;
  y: number;
  /** Footprint edge length: 1, or 2 for the Maelstrom/Engine and the Anchor (R-11.7, R-11.8). */
  size: 1 | 2;
  hp: number;
  maxHp: number;
  /**
   * Ice block (R-8): a frozen wright takes no damage; a frozen Drowned shatters (+2) on any hit.
   * Can't move or act; pushed or pulled, it slides until stopped.
   */
  frozen: boolean;
  /**
   * Wrights only, set by the Choir's frost song (R-11.7f): the ice holds through the coming round
   * end, so the wright stays frozen for the whole next player turn and thaws at the end of it.
   * Absent otherwise.
   */
  iceHolds?: true;
  /**
   * pace17 (R-10.1c): a map's practice Drowned, standing from the start so the calm turn has a
   * target. After the calm turn it is an ordinary Drowned; the flag only names it.
   */
  practice?: true;
  /** Drowned only: skips its next telegraph move (R-6.4). */
  mired: boolean;
  /** Siphon only: stored lightning, 0..2 (R-11.5). */
  charge: number;
  /** Drowned act order (bosses included); lower acts first (R-10.6). Wrights: 0. */
  order: number;
  /** Wrights: has moved this turn. */
  moved: boolean;
  /** Wrights: has acted this turn (also set when it cannot act any more). */
  acted: boolean;
  /** Wrights: the tile it stood on before its move this turn (for UndoMove), else null. */
  moveFrom: Coord | null;
  /** Wrights: BattleState.seq at the time of its move this turn (R-13.1), else -1. */
  moveSeq: number;
  /** Drowned: the telegraphed attack, or null (just surfaced, or nothing to do). */
  intent: Intent | null;
  /** Boss phase: 1 for most; the Maelstrom is 1 (eye) then 2 (Engine). */
  phase: 1 | 2;
  /**
   * bosses14: a boss that has dived (`BattleState.dive` is `under`): it takes no damage, can't be
   * frozen, sets no intent and doesn't act until the Drowned it called are sunk. Absent = false.
   */
  submerged?: true;
  /** bosses14: a Drowned a diving boss called up. Sinking every one brings the boss back. */
  called?: true;
}

// ---------------------------------------------------------------------------------------------
// Intents (R-11.2). Signal-orange telegraphs. Relative intents move with the unit.
// ---------------------------------------------------------------------------------------------

export type Intent =
  /** Hit the tile at (unit + dx,dy). Moves with the unit. */
  | { kind: 'melee'; dx: number; dy: number; damage: number }
  /**
   * A sweep (the Raker, enemies21): hit the tile at (unit + dx,dy) and its two neighbours across
   * that direction, 3 tiles in a row. Relative, moves with the unit like melee. Size 1 only.
   */
  | { kind: 'sweep'; dx: number; dy: number; damage: number }
  /** Lob at a fixed tile. Does not move with the unit. */
  | { kind: 'lob'; x: number; y: number; damage: number }
  /**
   * Flood the 2x2 with top-left (x,y). Fixed. `frost` (the Choir, R-11.7f): the 2x2 is
   * sung cold instead: water becomes ice and units on that water freeze. Houses are untouched.
   */
  | { kind: 'flood'; x: number; y: number; frost?: boolean }
  /** Maelstrom eye: eat every unit in the ring around the footprint. */
  | { kind: 'pull' }
  /**
   * A straight line of `length` tiles starting next to the unit in `dir` (relative, moves with
   * the unit; a size-2 unit's line runs from its edge on the side it faces, along its top row or
   * left column). `dig` turns ground in the line to water (Dredger). `drag` (the Anchor's chain):
   * the line catches only the first unit or house on it; a house is hit, a unit takes `damage` and
   * is dragged `drag` tiles back toward the Anchor (R-6, cause `drag`). `both` (R-11.7e): the line
   * also runs the opposite way, from the other edge along the same row or column; `dir`'s chain
   * resolves first, then the opposite one.
   */
  | {
      kind: 'line';
      dir: Dir;
      length: number;
      damage: number;
      dig: boolean;
      drag?: number;
      both?: boolean;
    }
  /** Lightning strikes on fixed tiles (the Engine). Each strike chains (R-7). */
  | { kind: 'strikes'; tiles: Coord[]; damage: number };

// ---------------------------------------------------------------------------------------------
// The Almanac (R-9)
// ---------------------------------------------------------------------------------------------

/** Every weather kind (wave 19 registry: the one list; the union keeps the same members). */
export const WEATHER_KINDS = ['rain', 'gust', 'frost', 'squall', 'fog', 'calm'] as const;
export type WeatherKind = (typeof WEATHER_KINDS)[number];

/** A drawn, fully-rolled card. Everything it will do is in here and shown before you act. */
export interface AlmanacCard {
  kind: WeatherKind;
  /** True when a Calm doubled this card (R-9.3). */
  wide: boolean;
  /** rain / gust / frost: which axis the bands run along. Gust: E/W => 'row', N/S => 'col'. */
  axis: 'row' | 'col' | null;
  /** rain / gust / frost: band indices (row y or column x), 1 band, or 2 when wide. */
  bands: number[];
  /** gust only. */
  dir: Dir | null;
  /** squall only: marked tiles (3, or 6 when wide). */
  marks: Coord[];
  /** fog only: how many of this turn's spawn marks are hidden (1, or 2 when wide). */
  hide: number;
}

export interface AlmanacState {
  /** Draw pile, top = index 0. Hidden from the player. */
  deck: WeatherKind[];
  discard: WeatherKind[];
  /** The card posted this turn; resolves in the weather phase. null only before the first draw. */
  current: AlmanacCard | null;
  /** A Calm resolved: the next drawn card is wide. */
  wideNext: boolean;
}

// ---------------------------------------------------------------------------------------------
// Spawns (R-11.3)
// ---------------------------------------------------------------------------------------------

export interface SpawnMark {
  x: number;
  y: number;
  def: UnitDefId;
  /** Hidden by Fog: not shown, not previewed. Still surfaces. */
  hidden: boolean;
  /** bosses14: placed by a diving boss; the Drowned it surfaces is `called`. */
  called?: true;
  /**
   * calm16 (R-10.1b): one of the map's starting Drowned, waiting to rise at the end of turn 1.
   * Easy never trims these (they are the battle, not a wave).
   */
  opening?: true;
}

// ---------------------------------------------------------------------------------------------
// Battle and run state
// ---------------------------------------------------------------------------------------------

export type BattlePhase = 'deploy' | 'player' | 'won' | 'lost';
export type BattleKind = 'battle' | 'boss' | 'final';

/**
 * depth24 (D-087): a battle's bonus goal, its third star. Set per map in content (`MapDef.bonus`);
 * the rules fold each action's events into `BattleState.bonus` (src/rules/bonus.ts).
 *  - multiKill: one hero action kills `n` Drowned;
 *  - quick: win on or before turn `turn`;
 *  - noHurt: no hero loses HP;
 *  - weatherKill / fallKill / bumpKill / crushKill / shatterKill / chainKill / feedKill: `n`
 *    Drowned die to the weather step, a fall, a bump, a push into another unit, a shatter, a
 *    bolt carried through water, or the Maelstrom's mouth.
 */
export type BonusKind =
  | 'multiKill'
  | 'quick'
  | 'noHurt'
  | 'weatherKill'
  | 'fallKill'
  | 'bumpKill'
  | 'crushKill'
  | 'shatterKill'
  | 'chainKill'
  | 'feedKill';

export interface BonusDef {
  kind: BonusKind;
  /** How many (every kind but quick and noHurt). Absent: 2 for multiKill, else 1. */
  n?: number;
  /** quick only: the last turn the win may come on. */
  turn?: number;
}

/** The bonus goal in play: the def plus where it stands. */
export interface BonusProgress extends BonusDef {
  /** Kills counted so far (the best single action for multiKill). */
  count: number;
  /** Met (it still needs the win to pay its star). */
  done?: true;
  /** Lost for this battle (noHurt only: a hero was hurt). */
  failed?: true;
}

export interface BattleStats {
  /** Drowned removed from the board by any cause (bosses' phase changes don't count). */
  kills: number;
  /** House hits = glass lost this battle. */
  housesHit: number;
  /** HP lost by wrights: the sum of `damage` event amounts on wrights only (D-019, PD-2). */
  wrightDamage: number;
  wrightsDown: number;
}

/** BattleState minus its own snapshot; used for Stillwater (R-13.2). */
export type BattleSnapshot = Omit<BattleState, 'turnStart'>;

export interface BattleState {
  mapId: MapId;
  regionId: RegionId;
  kind: BattleKind;
  width: number;
  height: number;
  /** Row-major: index = y * width + x. */
  tiles: Tile[];
  /** Live units only (dead units are removed). Order is insertion order, not act order. */
  units: Unit[];
  /** roster16 (R-10.1a): the heroes this battle began with, when fewer than three. Absent: all. */
  roster?: WrightId[];
  /** Deploy tiles from the map (used in the deploy phase only). */
  deploy: Coord[];
  /** Tiles where Drowned may surface. */
  spawnZone: Coord[];
  /** Spawn marks for this turn's surface phase. */
  spawns: SpawnMark[];
  /**
   * Marks to place per turn; index turn-1. Missing index => the `spawnCycle` if any, else the
   * last entry (boss and final battles) or 0 (R-11.3b).
   */
  spawnSchedule: number[];
  /** After the schedule runs out, repeat this cycle instead of the last entry (R-11.3b). */
  spawnCycle?: number[];
  /** No more marks while this many non-boss Drowned and marks are on the board (R-11.3b). */
  spawnCap?: number;
  /**
   * Easy (battles13): offered after a loss; every wave is halved, rounded down (`marksThisTurn`).
   * Absent = false.
   */
  easy?: boolean;
  /**
   * difficulty20 (R-14.7): the level this battle started at (`DIFFICULTY` row). Absent: Squall.
   * Calm also sets `easy`; Tempest adds Drowned HP and wave marks.
   */
  difficulty?: DifficultyId;
  /**
   * calm16 (R-10.1b): the battle's calm opening turn (turn 1 after deploy). No Drowned telegraph
   * or attack; the opening marks rise when it ends. Cleared by `endTurn`. Absent = false.
   */
  calm?: true;
  /**
   * The quick star's turn (battles13): win by clearing the shore on or before it. Absent = the
   * turn before `turnLimit`. Boss and final battles ignore it (their star is "no hero down").
   */
  starTurn?: number;
  /**
   * depth24 (D-087): the map's bonus goal and its progress, folded from each action's events
   * (src/rules/bonus.ts). Absent on a battle saved before depth24: its third star is then the old
   * quick / no-hero-down goal (`battleGoals`).
   */
  bonus?: BonusProgress;
  /**
   * bosses14, the boss's dive (its one mid-fight phase): when the bosses' summed HP first falls to
   * `at` (half), the hit that crosses stops there, every boss dives (`Unit.submerged`) and `calls`
   * Drowned are marked at once (they surface at the end of this turn). When those are sunk the
   * bosses rise (`done`). Absent when no boss on the board dives.
   */
  dive?: { at: number; calls: number; def?: UnitDefId; state: 'ready' | 'under' | 'done' };
  /** Region enemy pool for surfacing. */
  enemyPool: { def: UnitDefId; weight: number }[];
  /** 1-based. */
  turn: number;
  /** Regular battles: 5. 0 = no limit (boss/final). */
  turnLimit: number;
  phase: BattlePhase;
  /** Storm-glass. Mirrors RunState.glass during a battle; the run copies it back afterwards. */
  glass: number;
  glassMax: number;
  almanac: AlmanacState;
  /** Upgrades owned by the squad (the run's list, copied in). */
  upgrades: UpgradeId[];
  /** Stillwater rewinds left this battle (starts at 1). */
  /**
   * Player actions (move, undoMove, ability) applied since the turn began, oldest first (D-032).
   * `undo` replays all but the last from `turnStart`. Absent in saves from before D-032: read as [].
   */
  turnActions?: Action[];
  rewindsLeft: number;
  /** Battle state at the start of this player phase; null in deploy/won/lost. */
  turnStart: BattleSnapshot | null;
  /**
   * Rises by one on every battle action (deploys, moves, undoMove, abilities, endTurn); a rewind
   * sets it one past where it was, never back (D-017). The controller keys its caches by it.
   */
  seq: number;
  /** `seq` of the last ability resolved this player phase, -1 if none (R-13.1). */
  lastAbilitySeq: number;
  /** Next Drowned `order` number to hand out. */
  nextOrder: number;
  /** Next numeric suffix for surfaced unit ids ('d<n>'). */
  nextUnitNum: number;
  /** Independent streams, each forked from the battle seed (R-15). */
  rng: { ai: RngState; weather: RngState; deck: RngState; spawn: RngState };
  stats: BattleStats;
  /** Why the battle ended, once phase is won or lost. */
  result: BattleResult | null;
}

export type BattleResult =
  | { outcome: 'won'; reason: 'survived' | 'shoreCleared' | 'bossDefeated' | 'engineBroken' }
  | { outcome: 'lost'; reason: 'glassEmpty' | 'wrightsDown' };

export type RunStage =
  | 'chooseRegion'
  | 'battle'
  | 'reward' // battle won: show the reward screen, then 'continue'
  | 'upgrade' // a charge core to spend
  | 'won'
  | 'lost';

/** difficulty20 (R-14.7): the level a run plays at. The numbers are in src/rules/difficulty.ts. */
export type DifficultyId = 'calm' | 'squall' | 'tempest';

export interface RunState {
  /** The run seed string. Daily: dailySeed(date). Standard: chosen by the controller. */
  seed: string;
  mode: 'standard' | 'daily';
  /** Daily only: the UTC date 'YYYY-MM-DD'. */
  date: string | null;
  glass: number;
  glassMax: number;
  stage: RunStage;
  /** Regions finished (boss beaten), in the order played. */
  regionsDone: RegionId[];
  /** The region being played, or null between regions. */
  region: RegionId | null;
  /** 0-based battle index within the current region (regular battles 0..battles-1, then the boss). */
  battleIndex: number;
  /** Map ids chosen for each region (seeded; independent of region order). */
  regionMaps: Record<RegionId, MapId[]>;
  upgrades: UpgradeId[];
  /**
   * unlocks21: the extra upgrades (`UpgradeDef.extra`) this run's pool holds, fixed when the run
   * began from the player's star unlocks. Absent: none (every run before unlocks21, the daily).
   */
  extras?: UpgradeId[];
  /** Unspent charge cores. */
  cores: number;
  /** Guild record pages found (one per boss battle won, the final included), for the story screens. */
  pages: RegionId[];
  totals: BattleStats & { battlesWon: number };
  /**
   * roster16 (R-14.1a): the heroes who have joined, while fewer than three (the tutorial run:
   * Wren, then Osric, then Hesper, one more per battle). Absent: all three (every other run, and
   * any save from before roster16).
   */
  party?: WrightId[];
  /**
   * difficulty20 (R-14.7): the level the run's next battle starts at. Absent: Squall (and every
   * save from before difficulty20). Settings may change it between battles.
   */
  difficulty?: DifficultyId;
}

export interface GameState {
  /** Save schema version (C8). Bump on any breaking change to these types. */
  version: 1;
  /** null when playing a stand-alone battle (situations, dev scenes). */
  run: RunState | null;
  battle: BattleState | null;
}

// ---------------------------------------------------------------------------------------------
// Actions (R-4, R-10, R-13, R-14)
// ---------------------------------------------------------------------------------------------

export type Action =
  // battle: deploy phase
  | { type: 'deploy'; unit: WrightId; x: number; y: number }
  | { type: 'confirmDeploy' }
  // battle: player phase
  | { type: 'move'; unit: UnitId; x: number; y: number }
  | { type: 'undoMove'; unit: UnitId }
  /**
   * (x,y) is the target tile. Bolt: the struck tile. Gust: the tile next to Osric in the gust
   * direction. Draft: the tile of the unit pulled. Rime: the tile frozen.
   */
  | { type: 'ability'; unit: UnitId; ability: AbilityId; x: number; y: number }
  | { type: 'endTurn' }
  /** Casual (D-032): take back the last move, undoMove or ability of this turn. Repeatable. */
  | { type: 'undo' }
  /** Restart the turn. Unlimited since D-032. */
  | { type: 'rewind' }
  // run
  | { type: 'chooseRegion'; region: RegionId }
  | { type: 'startBattle' }
  | { type: 'continue' }
  | { type: 'pickUpgrade'; upgrade: UpgradeId }
  /** Spend a charge core to mend the glass +2 instead of an upgrade (D-020, R-14.3a). */
  | { type: 'mendGlass' }
  | { type: 'skipUpgrade' };

// ---------------------------------------------------------------------------------------------
// Events (C5). Ordered; the renderer plays them in sequence and never re-derives rules.
// Every event names the units and tiles involved and carries before/after values it needs.
// ---------------------------------------------------------------------------------------------

export type DamageSource =
  | 'bolt'
  | 'squall' // weather lightning
  | 'engine' // Engine strikes
  | 'bump'
  | 'attack' // a Drowned's melee/lob/line hit
  | 'spawnBlock'
  | 'gust' // Gust's wind hits the first unit in its line (R-4.4)
  | 'draft' // Draft's yank hits the unit it pulls (R-4.4)
  | 'rime' // Rime's frost bites the Drowned it freezes (R-4.4)
  | 'shards'; // Splinter: a shattering Drowned hits its neighbours (R-4.5)

export type Cause = 'move' | 'gust' | 'crosswind' | 'draft' | 'weather' | 'slide' | 'drag';

export type BattleStep =
  'deploy' | 'telegraph' | 'almanac' | 'player' | 'weather' | 'drowned' | 'surface' | 'roundEnd';

export type GameEvent =
  // flow
  | { type: 'step'; step: BattleStep; turn: number }
  | { type: 'battleStart'; mapId: MapId; turnLimit: number }
  | { type: 'battleWon'; reason: Extract<BattleResult, { outcome: 'won' }>['reason'] }
  | { type: 'battleLost'; reason: Extract<BattleResult, { outcome: 'lost' }>['reason'] }
  /** `undone` is set when this was one `undo` step (the action taken back), unset for a restart. */
  | { type: 'rewind'; rewindsLeft: number; undone?: Action }
  // wright actions
  | { type: 'deploy'; unit: UnitId; at: Coord }
  | { type: 'move'; unit: UnitId; path: Coord[] }
  | { type: 'undoMove'; unit: UnitId; from: Coord; to: Coord }
  | { type: 'cast'; unit: UnitId; ability: AbilityId; target: Coord; dir: Dir }
  // lightning (R-7)
  | { type: 'strike'; at: Coord; source: 'bolt' | 'squall' | 'engine'; from: Coord | null }
  /** One segment of a chain; depth = BFS distance from the struck tile; jump = Arc. */
  | { type: 'chain'; from: Coord; to: Coord; depth: number; jump: boolean }
  | { type: 'siphonFed'; unit: UnitId; at: Coord; chargeBefore: number; chargeAfter: number }
  // forces (R-6)
  /** One forced step of `unit` from `from` to `to`. */
  | { type: 'push'; unit: UnitId; from: Coord; to: Coord; dir: Dir; cause: Cause }
  /** The unit could not be moved (braced, frozen, boss). */
  | {
      type: 'pushResisted';
      unit: UnitId;
      at: Coord;
      dir: Dir;
      reason: 'braced' | 'frozen' | 'boss';
    }
  /** Stopped at the board edge: nothing happens (no damage). */
  | { type: 'pushEdge'; unit: UnitId; at: Coord; dir: Dir }
  | {
      type: 'bump';
      unit: UnitId;
      at: Coord;
      dir: Dir;
      into: { kind: 'unit'; unit: UnitId; at: Coord } | { kind: 'tile'; tile: TileKind; at: Coord };
    }
  | { type: 'fall'; unit: UnitId; at: Coord }
  | { type: 'eaten'; unit: UnitId; by: UnitId; from: Coord }
  | { type: 'mired'; unit: UnitId; at: Coord }
  | { type: 'unmired'; unit: UnitId }
  // health
  | {
      type: 'damage';
      unit: UnitId;
      at: Coord;
      source: DamageSource;
      /** Raw damage before modifiers. */
      base: number;
      /** HP actually lost. */
      amount: number;
      hpBefore: number;
      hpAfter: number;
      /** Why it was reduced or boosted, if it was. */
      mods: ('frozen' | 'armor' | 'grounded' | 'shatter' | 'submerged')[];
    }
  | { type: 'death'; unit: UnitId; at: Coord; side: Side; def: UnitDefId }
  | { type: 'wrightDown'; unit: UnitId }
  | {
      type: 'houseHit';
      at: Coord;
      cause: DamageSource | 'flood';
      glassBefore: number;
      glassAfter: number;
    }
  // cold (R-8)
  | { type: 'freeze'; unit: UnitId; at: Coord; cause: 'rime' | 'frost' }
  | { type: 'thaw'; unit: UnitId; at: Coord; cause: 'roundEnd' | 'shatter' }
  // terrain
  | {
      type: 'tile';
      at: Coord;
      from: TileKind;
      to: TileKind;
      cause: 'rime' | 'frost' | 'flood' | 'dig';
    }
  | { type: 'wet'; tiles: Coord[]; turns: number }
  | { type: 'dry'; tiles: Coord[] }
  // the Almanac (R-9)
  | { type: 'almanacDraw'; card: AlmanacCard; reshuffled: boolean }
  | { type: 'weather'; card: AlmanacCard }
  | { type: 'calm'; wideNext: true }
  // the Drowned (R-11)
  | { type: 'enemyMove'; unit: UnitId; path: Coord[] }
  | { type: 'intent'; unit: UnitId; intent: Intent | null }
  | { type: 'attack'; unit: UnitId; intent: Intent; tiles: Coord[] }
  | { type: 'attackSkipped'; unit: UnitId; reason: 'frozen' | 'mired' }
  | { type: 'spawnMarked'; marks: SpawnMark[] }
  | { type: 'spawnBlocked'; at: Coord; by: UnitId }
  /** depth18: `hp` only when it differs from the def's (a hardy Drowned, R-11.1a). */
  | { type: 'surface'; unit: UnitId; def: UnitDefId; at: Coord; hp?: number }
  | { type: 'bossPhase'; unit: UnitId; phase: 2; def: UnitDefId; hp: number }
  /** bosses14: the bosses dive at half strength and call `marks` (already in `spawns`). */
  | { type: 'bossDive'; units: UnitId[]; def: UnitDefId; marks: SpawnMark[] }
  /** bosses14: the Drowned the bosses called are sunk; the bosses rise (no attack this turn). */
  | { type: 'bossRise'; units: UnitId[]; def: UnitDefId }
  // run
  | { type: 'glassRestored'; glassBefore: number; glassAfter: number }
  | { type: 'coreGained'; cores: number }
  | { type: 'upgradePicked'; upgrade: UpgradeId };

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}

/** The outcome an action would have. Identical to applyAction's result (R-13.3). */
export interface Preview extends ApplyResult {
  /** Convenience totals over `events`. */
  summary: { housesHit: number; kills: number; wrightDamage: number; wrightsDown: number };
}

// ---------------------------------------------------------------------------------------------
// Content definitions (C6). JSON-serialisable; live under src/content/data/.
// ---------------------------------------------------------------------------------------------

export type AttackDef =
  | { kind: 'melee'; damage: number }
  /** The Raker (enemies21): the front tile and both tiles beside it, `damage` each (R-11.2). */
  | { kind: 'sweep'; damage: number }
  | { kind: 'lob'; damage: number; minRange: number; maxRange: number }
  /** `frost`: the Choir sings flood on odd turns and frost on even turns (R-11.7f). */
  | { kind: 'flood'; size: 2; reach: number; frost?: boolean }
  | { kind: 'pull' }
  /**
   * `drag`: the Anchor's chain catches the first thing on the line, bites it for `damage` and
   * drags it (R-11.7e). `both`: it throws the chain both ways along one axis (needs `drag`).
   */
  | { kind: 'line'; length: number; damage: number; dig: boolean; drag?: number; both?: boolean }
  | { kind: 'strikes'; count: number; damage: number }
  | { kind: 'none' };

export interface UnitDef {
  id: UnitDefId;
  name: string;
  side: Side;
  hp: number;
  /** Tiles per move (wrights: their move; Drowned: telegraph move). */
  move: number;
  size: 1 | 2;
  /** Damage taken is reduced by this (min 0). */
  armor: number;
  /** Cannot be pushed, pulled or slid. */
  braced: boolean;
  /** Floats: ignores chasm falls, water mire and ice slides; may stand over chasm. */
  flier: boolean;
  /** Bosses act before other Drowned, are never eaten and never fall. */
  boss: boolean;
  /** Lightning feeds it instead of hurting it; chains stop on it (Siphon). */
  drinksLightning: boolean;
  /**
   * Rime, the Frost card and the frost song can freeze it. Absent means true; the Engine and the
   * Anchor set false (R-8.1, D-015).
   */
  freezable?: boolean;
  /**
   * A boss whose footprint conducts like the tile under it (the Dredger, the Choir): chains reach
   * it and run on through it. Absent means false (R-7.3, R-11.7b).
   */
  conductive?: boolean;
  attack: AttackDef;
  /** Wrights: their abilities. */
  abilities: AbilityId[];
  /** Maelstrom: what it becomes at 0 HP in phase 1. */
  nextPhase: UnitDefId | null;
  /**
   * bosses14: at half strength this boss dives and calls `calls` Drowned; it rises when they are
   * sunk (`BattleState.dive`). `def`: what it calls (absent = the battle's enemy pool). Absent =
   * it never dives.
   */
  dive?: { calls: number; def?: UnitDefId };
  /**
   * bossfeel15: the boss's one weak spot, named on its inspect card. Absent = none.
   * - `mire`: its tile always conducts; lightning that reaches it through water jams it: it is
   *   stuck (`mired`), skips its attack this turn and doesn't move at the next telegraph.
   * - `chainFreeze`: Rime's lance leaves it frozen after the shatter, so it skips its attack.
   */
  exploit?: 'mire' | 'chainFreeze';
}

export interface AbilityDef {
  id: AbilityId;
  wright: WrightId;
  name: string;
  /** Player-facing one-liner. */
  text: string;
  minRange: number;
  maxRange: number;
  /** Bolt: the strike. Gust: the hit on the first unit. Rime: the hit on a Drowned. Draft: 0. */
  damage: number;
  /** Gust: line length. Draft: pull distance (at most). Rime: tiles affected. */
  size: number;
  /**
   * kit11 (docs/design/kit11.md): `hurl` makes Gust hurl the first unit 1–maxRange ahead until it
   * slams (damage = the slam); `lance` makes Rime shatter the first Drowned for damage + 2 and
   * freeze the Drowned behind it. Absent: the classic kit.
   */
  style?: 'hurl' | 'lance';
}

export interface UpgradeDef {
  id: UpgradeId;
  wright: WrightId;
  name: string;
  text: string;
  /** unlocks21: offered only in a run whose `extras` lists it (earned with stars). */
  extra?: boolean;
}

export interface MapDef {
  id: MapId;
  name: string;
  region: RegionId;
  kind: BattleKind;
  /**
   * Rows, top (y = 0) first, one char per tile: g ground, d wet ground (wet 2), w water, i ice,
   * c chasm, r rock, M mountain, h house. Boss footprints are placed via `units`.
   */
  rows: string[];
  /** At least 3 tiles; wrights deploy here. */
  deploy: Coord[];
  spawnZone: Coord[];
  /**
   * Drowned present at turn 1 (they telegraph after deploy). calm16: a non-boss one is an opening
   * mark that rises after the calm turn, unless `practice` (pace17, R-10.1c): it stands from the
   * start, so the calm turn has one target to try a new hero's trick on.
   */
  units: { def: UnitDefId; x: number; y: number; practice?: boolean }[];
  /** Spawn marks per turn, index turn-1. */
  spawnSchedule: number[];
  /**
   * Boss and final maps: once `spawnSchedule` runs out, repeat this cycle (index (turn - 1 -
   * schedule length) mod cycle length) instead of the schedule's last entry. `[0, 1]` is a
   * Drowned every other turn (R-11.3b).
   */
  spawnCycle?: number[];
  /**
   * At most this many non-boss Drowned (living, plus marks already placed) at once: a turn places
   * only as many marks as fit under the cap (R-11.3b).
   */
  spawnCap?: number;
  /** The quick star's turn (battles13); absent = the turn before `turnLimit`. Regular maps only. */
  starTurn?: number;
  /** depth24 (D-087): the bonus goal (the third star). Every non-dev map has one (validate.ts). */
  bonus?: BonusDef;
  /** 4 for regular battles (battles13), 0 for boss/final. */
  turnLimit: number;
  /** Overrides the region's spawn table for this map (D-015). */
  enemyPool?: { def: UnitDefId; weight: number }[];
  /** Overrides the region's Almanac deck for this map (D-015). */
  deck?: { kind: WeatherKind; count: number }[];
  /** One-line player-facing description. */
  blurb?: string;
}

export interface RegionDef {
  id: RegionId;
  name: string;
  /** One-line flavour for the region picker; optional (D-024). */
  blurb?: string;
  /** 'free' regions are chosen in any order; the 'last' region is played after all others. */
  order: 'free' | 'last';
  /** Regular battles per run in this region (2; 0 for the Bay, D-024). */
  battles: number;
  mapPool: MapId[];
  bossMap: MapId;
  enemyPool: { def: UnitDefId; weight: number }[];
  deck: { kind: WeatherKind; count: number }[];
  /**
   * depth18 (R-11.1a): Drowned kinds that are hardy here: +1 max HP in this region's regular
   * battles (never bosses, never a boss's called Drowned). Absent = none.
   */
  hardy?: UnitDefId[];
}

export interface Content {
  units: Record<UnitDefId, UnitDef>;
  abilities: Record<AbilityId, AbilityDef>;
  upgrades: Record<UpgradeId, UpgradeDef>;
  maps: Record<MapId, MapDef>;
  regions: Record<RegionId, RegionDef>;
}

// ---------------------------------------------------------------------------------------------
// Setup for a stand-alone or run battle (situations, dev scenes, newBattle)
// ---------------------------------------------------------------------------------------------

export interface BattleSetup {
  map: MapDef;
  /** Battle seed string (R-15). */
  seed: string;
  glass: number;
  glassMax: number;
  upgrades: UpgradeId[];
  /** Overrides content.regions[map.region].deck (situations and dev scenes have no region). */
  deck?: { kind: WeatherKind; count: number }[];
  /** Overrides content.regions[map.region].enemyPool. */
  enemyPool?: { def: UnitDefId; weight: number }[];
  /**
   * roster16 (R-10.1a): the heroes in this battle, in WRIGHT_IDS order. Absent: all three. The
   * tutorial run starts with Wren alone and adds a hero each battle (`RunState.party`).
   */
  roster?: readonly WrightId[];
  /** difficulty20 (R-14.7): the level to start at. Absent: Squall. */
  difficulty?: DifficultyId;
  /**
   * Optional mid-battle start (situations): skips deploy and the first telegraph and starts in
   * the player phase of `turn` with exactly these units, intents, spawns and card.
   */
  start?: {
    turn: number;
    units: {
      id: UnitId;
      def: UnitDefId;
      x: number;
      y: number;
      hp?: number;
      intent?: Intent | null;
      frozen?: boolean;
    }[];
    spawns: SpawnMark[];
    card: AlmanacCard;
    /** Per-tile wetness overrides (map 'd' already gives wet 2). */
    wet?: { x: number; y: number; turns: number }[];
  };
}

// ---------------------------------------------------------------------------------------------
// The rules API (C2). Bodies are wave 1 (rules-core). All functions are pure: they never mutate
// their arguments and use no clock, DOM or Math.random.
// ---------------------------------------------------------------------------------------------

export type NewRun = (opts: {
  seed: string;
  mode: 'standard' | 'daily';
  date: string | null;
  /** difficulty20: the run's level (standard runs only). Absent: Squall. */
  difficulty?: DifficultyId;
  /** unlocks21: extra upgrades unlocked for this run's pool (standard runs only). */
  extras?: readonly UpgradeId[];
}) => GameState;
export type NewBattle = (setup: BattleSetup) => BattleState;
export type ApplyAction = (state: GameState, action: Action) => ApplyResult;
/** Same result as applyAction, on a copy (R-13.3). */
export type PreviewAction = (state: GameState, action: Action) => Preview;
/**
 * What ending the turn now would do, through the end of the surface step, with Fog-hidden spawns
 * left out (R-13.3). This is what the board shows while you plan.
 */
export type ForecastTurn = (state: GameState) => Preview;
/** Every legal action in canonical order (R-13.4). */
export type LegalActions = (state: GameState) => Action[];

export interface RulesApi {
  newRun: NewRun;
  newBattle: NewBattle;
  applyAction: ApplyAction;
  previewAction: PreviewAction;
  forecastTurn: ForecastTurn;
  legalActions: LegalActions;
}

/**
 * The real rules (D-032): RulesApi plus the casual conveniences. Each is also reachable without
 * them: `undo` is an Action, `canUndo` and `autoDeployActions` are pure exports of `src/rules`.
 */
export interface CasualRulesApi extends RulesApi {
  /**
   * Casual (D-032): place the wrights on sensible deploy tiles and begin turn 1. Deterministic.
   * A state that is not in the deploy phase is returned unchanged (a copy).
   */
  autoDeploy: (state: GameState) => GameState;
  /** Casual (D-032): the state with this turn's last player action taken back (see `canUndo`). */
  undoAction: (state: GameState) => GameState;
  /** Casual (D-032): is there a player action this turn to take back? */
  canUndo: (state: GameState) => boolean;
}

/** Bind the rules to a content pack once (D-004: rules never import content data). */
export type CreateRules = (content: Content) => CasualRulesApi;
