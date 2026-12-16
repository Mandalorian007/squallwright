// The nine situations of docs/situations.md as typed test data (walked by hand in docs/rules.md,
// appendices A–I). Wave 1 (rules-core) runs each line headlessly:
//
//   const rules = createRules(content);
//   let state: GameState = { version: 1, run: null, battle: rules.newBattle(setupOf(s, line)) };
//   for (const a of line.actions) ({ state, events } = rules.applyAction(state, a)) // collect
//   then check line.expect against the final state and every event emitted.
//
// Expectations are read after the last action (always `endTurn`). For a non-final turn that
// includes the next turn's telegraph, so positions and the frozen flag (thawed at round end) are
// asserted through events, not the final state. HP, life and the stats are stable by then.
//
// Where a line needed a step the situation text leaves out (F-1 in docs/rules.md §18) the extra
// action is marked `// F-1`.

import type {
  Action,
  AlmanacCard,
  BattleSetup,
  Coord,
  Dir,
  GameEvent,
  Intent,
  MapDef,
  SpawnMark,
  UpgradeId,
  WeatherKind,
} from '../types';

export type Rating = 'best' | 'ok' | 'bad';

export interface SituationUnit {
  id: string;
  def: string;
  x: number;
  y: number;
  hp?: number;
  intent?: Intent | null;
}

export interface LineExpect {
  /** stats.kills after the line. */
  kills: number;
  /** Glass at the start minus glass at the end. */
  glassLost: number;
  /** stats.wrightDamage: HP lost by wrights through damage events (eaten is not damage). */
  wrightDamage: number;
  /** stats.wrightsDown. */
  wrightsDown: number;
  /** Battle outcome, or null if the battle goes on. */
  outcome: 'won' | 'lost' | null;
  /** Per-unit checks on the final state. alive:false means the id is no longer on the board. */
  units?: { id: string; alive: boolean; hp?: number }[];
  /**
   * Each entry must match some emitted event (every listed field deep-equal), and the matches
   * must appear in this order. Other events may come in between.
   */
  events?: Partial<GameEvent>[];
}

export interface SituationLine {
  name: string;
  rating: Rating;
  upgrades?: UpgradeId[];
  actions: Action[];
  expect: LineExpect;
}

export interface Situation {
  id: number;
  name: string;
  /** Appendix in docs/rules.md. */
  appendix: string;
  map: MapDef;
  turn: number;
  glass: number;
  units: SituationUnit[];
  spawns: SpawnMark[];
  card: AlmanacCard;
  wet?: { x: number; y: number; turns: number }[];
  lines: SituationLine[];
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const at = (x: number, y: number): Coord => ({ x, y });

function map(id: string, rows: string[], kind: MapDef['kind'], turnLimit: number): MapDef {
  return {
    id: `situation-${id}`,
    name: `Situation ${id}`,
    region: 'situations',
    kind,
    rows,
    deploy: [],
    spawnZone: [],
    units: [],
    spawnSchedule: [0, 0, 0, 0, 0],
    turnLimit,
  };
}

function card(kind: WeatherKind, extra: Partial<AlmanacCard> = {}): AlmanacCard {
  return { kind, wide: false, axis: null, bands: [], dir: null, marks: [], hide: 0, ...extra };
}

const calm = (): AlmanacCard => card('calm');

const melee = (dx: number, dy: number, damage = 1): Intent => ({ kind: 'melee', dx, dy, damage });
const lob = (x: number, y: number, damage = 1): Intent => ({ kind: 'lob', x, y, damage });

const S = (x: number, y: number): SituationUnit => ({ id: 'wren', def: 'wren', x, y });
const G = (x: number, y: number): SituationUnit => ({ id: 'osric', def: 'osric', x, y });
const F = (x: number, y: number): SituationUnit => ({ id: 'hesper', def: 'hesper', x, y });
// Beetles and spitters in the situations start wounded at 2 HP (of 3), so one bolt still kills
// them and each puzzle turns on where things stand, not on HP sums (docs/situations.md).
const beetle = (id: string, x: number, y: number, i: Intent): SituationUnit => ({
  id,
  def: 'beetle',
  x,
  y,
  hp: 2,
  intent: i,
});

const move = (unit: string, x: number, y: number): Action => ({ type: 'move', unit, x, y });
const bolt = (x: number, y: number): Action => ({
  type: 'ability',
  unit: 'wren',
  ability: 'bolt',
  x,
  y,
});
const gust = (x: number, y: number): Action => ({
  type: 'ability',
  unit: 'osric',
  ability: 'gust',
  x,
  y,
});
const draft = (x: number, y: number): Action => ({
  type: 'ability',
  unit: 'osric',
  ability: 'draft',
  x,
  y,
});
const rime = (x: number, y: number): Action => ({
  type: 'ability',
  unit: 'hesper',
  ability: 'rime',
  x,
  y,
});
const endTurn: Action = { type: 'endTurn' };

const died = (unit: string): Partial<GameEvent> => ({ type: 'death', unit });
const house = (x: number, y: number): Partial<GameEvent> => ({ type: 'houseHit', at: at(x, y) });
const pushed = (unit: string, from: Coord, to: Coord, dir: Dir): Partial<GameEvent> => ({
  type: 'push',
  unit,
  from,
  to,
  dir,
});

/** The deck for situation boards: Calm only, so the turn after a line is quiet. */
export const SITUATION_DECK: { kind: WeatherKind; count: number }[] = [{ kind: 'calm', count: 4 }];

/** Turns a situation and one of its lines into a BattleSetup for newBattle. */
export function setupOf(s: Situation, line: SituationLine): BattleSetup {
  return {
    map: s.map,
    seed: `situation-${s.id}`,
    glass: s.glass,
    glassMax: 7,
    upgrades: line.upgrades ?? [],
    deck: SITUATION_DECK,
    enemyPool: [{ def: 'beetle', weight: 1 }],
    start: {
      turn: s.turn,
      units: s.units.map((u) => ({
        id: u.id,
        def: u.def,
        x: u.x,
        y: u.y,
        ...(u.hp !== undefined ? { hp: u.hp } : {}),
        ...(u.intent !== undefined ? { intent: u.intent } : {}),
      })),
      spawns: s.spawns,
      card: s.card,
      ...(s.wet ? { wet: s.wet } : {}),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The nine situations
// ---------------------------------------------------------------------------------------------

const sit1: Situation = {
  id: 1,
  name: 'Block the surface',
  appendix: 'A',
  map: map('1', ['ggggrg', 'gggggg', 'gggggg', 'gggggg', 'gghggg', 'gggggg'], 'battle', 5),
  turn: 1,
  glass: 7,
  // The shellback K (full 3 HP, armor 1) behind the rock at (4,0) can't be killed this turn by any
  // line (tune10 searched every turn), so the shore stays held and the marks still matter: an empty shore would win at
  // once and wash them out (R-12.3).
  units: [
    S(2, 0),
    G(3, 2),
    F(0, 2),
    beetle('B', 2, 3, melee(0, 1)),
    { id: 'K', def: 'shellback', x: 5, y: 0, intent: null },
  ],
  spawns: [
    { x: 4, y: 1, def: 'beetle', hidden: false },
    { x: 1, y: 1, def: 'beetle', hidden: false },
  ],
  card: calm(),
  lines: [
    {
      name: 'Kill the beetle',
      rating: 'ok',
      actions: [bolt(2, 3), endTurn],
      expect: {
        kills: 1,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'B', alive: false },
          { id: 'K', alive: true, hp: 3 },
        ],
        events: [died('B'), { type: 'surface', at: at(4, 1) }, { type: 'surface', at: at(1, 1) }],
      },
    },
    {
      name: 'Block both spawns',
      rating: 'bad',
      actions: [move('osric', 4, 1), move('hesper', 1, 1), endTurn],
      expect: {
        kills: 0,
        glassLost: 1,
        wrightDamage: 2,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'osric', alive: true, hp: 2 },
          { id: 'hesper', alive: true, hp: 2 },
          { id: 'B', alive: true, hp: 2 },
        ],
        events: [
          house(2, 4),
          { type: 'spawnBlocked', at: at(4, 1), by: 'osric' },
          { type: 'spawnBlocked', at: at(1, 1), by: 'hesper' },
        ],
      },
    },
    {
      name: 'Kill it and block both',
      rating: 'best',
      actions: [bolt(2, 3), move('osric', 4, 1), move('hesper', 1, 1), endTurn],
      expect: {
        kills: 1,
        glassLost: 0,
        wrightDamage: 2,
        wrightsDown: 0,
        // Only the shellback is left on the shore, not three Drowned: the blocks bought the turn.
        outcome: null,
        units: [
          { id: 'B', alive: false },
          { id: 'K', alive: true, hp: 3 },
          { id: 'osric', alive: true, hp: 2 },
          { id: 'hesper', alive: true, hp: 2 },
        ],
        events: [
          died('B'),
          { type: 'spawnBlocked', at: at(4, 1), by: 'osric' },
          { type: 'spawnBlocked', at: at(1, 1), by: 'hesper' },
        ],
      },
    },
  ],
};

const sit2: Situation = {
  id: 2,
  name: 'Get her out of the chain',
  appendix: 'B',
  map: map('2', ['gggggg', 'gwwggg', 'ggwggg', 'ggwwwg', 'gghghg', 'gggggg'], 'battle', 5),
  turn: 2,
  glass: 4,
  units: [
    S(0, 1),
    G(3, 1),
    F(3, 3),
    beetle('B1', 1, 1, melee(-1, 0)),
    beetle('B2', 2, 3, melee(0, 1)),
    beetle('B3', 4, 3, melee(0, 1)),
  ],
  spawns: [],
  card: calm(),
  lines: [
    {
      name: 'Bolt the river now',
      rating: 'bad',
      // The bolt clears the shore, so the battle ends on it (R-10.4): no End turn.
      actions: [bolt(2, 1)],
      expect: {
        kills: 3,
        glassLost: 0,
        wrightDamage: 2,
        wrightsDown: 0,
        outcome: 'won',
        units: [
          { id: 'hesper', alive: true, hp: 1 },
          { id: 'B1', alive: false },
          { id: 'B2', alive: false },
          { id: 'B3', alive: false },
        ],
        events: [
          { type: 'strike', at: at(2, 1), source: 'bolt' },
          { type: 'chain', to: at(2, 2), depth: 1 },
          { type: 'chain', to: at(1, 1), depth: 1 },
          { type: 'chain', to: at(2, 3), depth: 2 },
          { type: 'chain', to: at(3, 3), depth: 3 },
          { type: 'chain', to: at(4, 3), depth: 4 },
        ],
      },
    },
    {
      name: 'Draft her out, then bolt',
      rating: 'best',
      actions: [draft(3, 3), bolt(2, 1)],
      expect: {
        kills: 3,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: 'won',
        units: [{ id: 'hesper', alive: true, hp: 3 }],
        events: [
          pushed('hesper', at(3, 3), at(3, 2), 'N'),
          died('B1'),
          died('B2'),
          died('B3'),
          { type: 'battleWon', reason: 'shoreCleared' },
        ],
      },
    },
    {
      name: 'Ice the river to shield her',
      rating: 'bad',
      actions: [move('hesper', 3, 2) /* F-1 */, rime(2, 2), bolt(2, 1), endTurn],
      expect: {
        kills: 1,
        glassLost: 2,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'B1', alive: false },
          { id: 'B2', alive: true, hp: 2 },
          { id: 'B3', alive: true, hp: 2 },
        ],
        events: [
          { type: 'tile', at: at(2, 2), from: 'water', to: 'ice', cause: 'rime' },
          died('B1'),
          house(2, 4),
          house(4, 4),
        ],
      },
    },
  ],
};

const sit3: Situation = {
  id: 3,
  name: 'The Siphon drinks the bolt',
  appendix: 'C',
  map: map('3', ['gggggg', 'gwwwgg', 'gggwgg', 'gggwwg', 'ggghhg', 'gggggg'], 'battle', 5),
  turn: 3,
  glass: 5,
  units: [
    S(0, 1),
    G(2, 0),
    F(5, 2),
    { id: 'Q', def: 'siphon', x: 2, y: 1, intent: melee(0, 1) },
    beetle('B1', 3, 3, melee(0, 1)),
    beetle('B2', 4, 3, melee(0, 1)),
  ],
  spawns: [],
  card: calm(),
  lines: [
    {
      name: 'Bolt the river',
      rating: 'bad',
      actions: [bolt(1, 1), endTurn],
      expect: {
        kills: 0,
        glassLost: 2,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'Q', alive: true, hp: 2 },
          { id: 'B1', alive: true, hp: 2 },
          { id: 'B2', alive: true, hp: 2 },
        ],
        events: [
          { type: 'siphonFed', unit: 'Q', chargeBefore: 0, chargeAfter: 1 },
          house(3, 4),
          house(4, 4),
        ],
      },
    },
    {
      name: 'Gust it out, then bolt',
      rating: 'ok',
      actions: [gust(2, 1), bolt(1, 1), endTurn],
      expect: {
        kills: 2,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'Q', alive: true, hp: 1 },
          { id: 'B1', alive: false },
          { id: 'B2', alive: false },
        ],
        events: [
          { type: 'damage', unit: 'Q', source: 'gust', amount: 1 },
          pushed('Q', at(2, 1), at(2, 2), 'S'),
          { type: 'chain', to: at(4, 3), depth: 5 },
          died('B1'),
          died('B2'),
          { type: 'attack', unit: 'Q', tiles: [at(2, 3)] },
        ],
      },
    },
    {
      // Rime's frost bites for 2: the Siphon (2 HP) dies before it can drink, and the bolt runs
      // the whole river. The last Drowned falls, so the battle ends on the bolt (R-10.4).
      name: 'Frost the Siphon, then bolt',
      rating: 'best',
      actions: [move('hesper', 2, 2), rime(2, 1), bolt(1, 1)],
      expect: {
        kills: 3,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: 'won',
        units: [{ id: 'Q', alive: false }],
        events: [
          { type: 'damage', unit: 'Q', source: 'rime', amount: 2 },
          died('Q'),
          died('B1'),
          died('B2'),
          { type: 'battleWon', reason: 'shoreCleared' },
        ],
      },
    },
  ],
};

const sit4: Situation = {
  id: 4,
  name: 'Let the wind finish it',
  appendix: 'D',
  map: map('4', ['gggggg', 'gggggc', 'gggggc', 'gggggc', 'gghghc', 'gggggg'], 'battle', 5),
  turn: 3,
  glass: 5,
  units: [
    S(2, 0),
    G(1, 3),
    F(1, 2),
    beetle('B1', 2, 3, melee(0, 1)),
    beetle('B2', 4, 3, melee(0, 1)),
  ],
  spawns: [],
  card: card('gust', { axis: 'row', bands: [3], dir: 'E' }),
  lines: [
    {
      name: 'Bolt the west beetle',
      rating: 'best',
      actions: [bolt(2, 3), endTurn],
      expect: {
        kills: 2,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        // The wind drops B2 into the chasm and the shore is clear after the weather (R-10.4).
        outcome: 'won',
        units: [
          { id: 'B1', alive: false },
          { id: 'B2', alive: false },
          { id: 'osric', alive: true, hp: 3 },
        ],
        events: [
          died('B1'),
          pushed('B2', at(4, 3), at(5, 3), 'E'),
          { type: 'fall', unit: 'B2', at: at(5, 3) },
          pushed('osric', at(1, 3), at(2, 3), 'E'),
          { type: 'battleWon', reason: 'shoreCleared' },
        ],
      },
    },
    {
      name: 'Gust the whole row east',
      rating: 'bad',
      actions: [gust(2, 3), endTurn],
      expect: {
        kills: 1,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [{ id: 'B1', alive: true, hp: 1 }],
        events: [
          { type: 'fall', unit: 'B2', at: at(5, 3) },
          pushed('B1', at(2, 3), at(3, 3), 'E'),
          pushed('B1', at(3, 3), at(4, 3), 'E'),
          house(4, 4),
        ],
      },
    },
    {
      // Rime's frost bites for 2 and kills the wounded beetle, so the wind is clear again. It
      // works, but Hesper has to step in to reach; Wren's bolt does it from where she stands.
      name: 'Frost the west beetle',
      rating: 'ok',
      actions: [move('hesper', 2, 2) /* F-1 */, rime(2, 3), endTurn],
      expect: {
        kills: 2,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: 'won',
        units: [
          { id: 'B1', alive: false },
          { id: 'osric', alive: true, hp: 3 },
        ],
        events: [
          { type: 'damage', unit: 'B1', source: 'rime', amount: 2 },
          died('B1'),
          { type: 'fall', unit: 'B2', at: at(5, 3) },
          { type: 'battleWon', reason: 'shoreCleared' },
        ],
      },
    },
  ],
};

const sit5: Situation = {
  id: 5,
  name: 'Let the frost lock them',
  appendix: 'E',
  map: map('5', ['gggggg', 'gggggg', 'gwwwwg', 'gggggg', 'ghgghg', 'gggggg'], 'battle', 5),
  turn: 4,
  glass: 4,
  units: [
    S(4, 0),
    G(1, 0),
    F(5, 1),
    beetle('B1', 1, 3, melee(0, 1)),
    beetle('B2', 4, 3, melee(0, 1)),
    { id: 'P', def: 'spitter', x: 5, y: 0, hp: 2, intent: lob(1, 4) },
  ],
  spawns: [],
  card: card('frost', { axis: 'row', bands: [2] }),
  lines: [
    {
      name: 'Bolt a beetle, frost the spitter',
      rating: 'bad',
      actions: [bolt(4, 3), rime(5, 0), endTurn],
      expect: {
        kills: 2,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        events: [
          died('B2'),
          { type: 'damage', unit: 'P', source: 'rime', amount: 2 },
          died('P'),
          house(1, 4), // B1 is left on the ground, out of the frost row
        ],
      },
    },
    {
      name: 'Draft one in, bolt the spitter',
      rating: 'bad',
      actions: [draft(1, 3), bolt(5, 0), endTurn],
      expect: {
        kills: 1,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        events: [
          pushed('B1', at(1, 3), at(1, 2), 'N'),
          { type: 'mired', unit: 'B1', at: at(1, 2) },
          died('P'),
          { type: 'freeze', unit: 'B1', cause: 'frost' },
          house(4, 4),
        ],
      },
    },
    {
      name: 'Draft, bolt, freeze',
      rating: 'best',
      actions: [draft(1, 3), bolt(4, 3), rime(5, 0), endTurn],
      expect: {
        kills: 2,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        events: [
          { type: 'mired', unit: 'B1', at: at(1, 2) },
          died('B2'),
          died('P'),
          { type: 'freeze', unit: 'B1', cause: 'frost' },
          { type: 'attackSkipped', unit: 'B1', reason: 'frozen' },
        ],
      },
    },
  ],
};

const sit6: Situation = {
  id: 6,
  name: 'Soaked ground',
  appendix: 'F',
  map: map('6', ['gggggg', 'gggggg', 'gggggg', 'dddddd', 'hghggh', 'gggggg'], 'battle', 5),
  turn: 3,
  glass: 5,
  units: [
    S(3, 0),
    G(2, 1),
    F(4, 3),
    beetle('B1', 0, 3, melee(0, 1)),
    beetle('B3', 5, 3, melee(0, 1)),
    { id: 'P', def: 'spitter', x: 2, y: 2, hp: 2, intent: lob(2, 4) },
  ],
  spawns: [],
  card: calm(), // F-4: the situation gives no card for this turn
  lines: [
    {
      name: 'Bolt the wet row',
      rating: 'bad',
      actions: [bolt(3, 3), endTurn],
      expect: {
        kills: 2,
        glassLost: 1,
        wrightDamage: 2,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'hesper', alive: true, hp: 1 },
          { id: 'P', alive: true, hp: 2 },
        ],
        // Deaths in chain reach order (R-7 step 5): E before W, so B3 then B1.
        events: [died('B3'), died('B1'), house(2, 4)],
      },
    },
    {
      // Rime's frost kills the wounded spitter, and stepping up to cast takes Hesper off the wet
      // row. The bolt then clears the shore (R-10.4).
      name: 'Frost the spitter, bolt the row',
      rating: 'best',
      actions: [move('hesper', 3, 2), rime(2, 2), bolt(3, 3)],
      expect: {
        kills: 3,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: 'won',
        units: [
          { id: 'P', alive: false },
          { id: 'hesper', alive: true, hp: 3 },
        ],
        events: [died('P'), died('B3'), died('B1'), { type: 'battleWon', reason: 'shoreCleared' }],
      },
    },
    {
      name: 'Step off, shove it on, bolt',
      rating: 'best',
      actions: [move('hesper', 4, 2), gust(2, 2), bolt(3, 3)],
      expect: {
        kills: 3,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: 'won',
        units: [
          { id: 'P', alive: false },
          { id: 'hesper', alive: true, hp: 3 },
        ],
        // Reach order: P at (2,3) is depth 1, then B3 (5,3) at depth 2, then B1 (0,3) at depth 3.
        events: [
          pushed('P', at(2, 2), at(2, 3), 'S'),
          died('P'),
          died('B3'),
          died('B1'),
          { type: 'battleWon', reason: 'shoreCleared' },
        ],
      },
    },
  ],
};

const sit7: Situation = {
  id: 7,
  name: 'Last turn: ignore the kills',
  appendix: 'G',
  map: map('7', ['gggggg', 'gggggg', 'gggggg', 'gggggg', 'ghghhg', 'gggggg'], 'battle', 5),
  turn: 5,
  glass: 2,
  units: [
    S(3, 0),
    G(4, 2),
    F(0, 3),
    { id: 'H', def: 'shellback', x: 1, y: 3, intent: melee(0, 1, 2) },
    beetle('B', 3, 3, melee(0, 1)),
    { id: 'P', def: 'spitter', x: 5, y: 0, hp: 2, intent: lob(4, 4) },
  ],
  spawns: [],
  card: calm(),
  lines: [
    {
      name: 'Take the kills',
      rating: 'bad',
      actions: [bolt(3, 3), rime(1, 3), endTurn],
      expect: {
        kills: 1,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: 'won',
        events: [died('B'), house(4, 4), { type: 'battleWon', reason: 'survived' }],
      },
    },
    {
      name: 'Shove the beetle down',
      rating: 'bad',
      actions: [bolt(5, 0), rime(1, 3), move('osric', 3, 2), gust(3, 3), endTurn],
      // Gust's hit and the bump kill the beetle, but the bump still breaks the house it hits.
      expect: {
        kills: 2,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: 'won',
        units: [{ id: 'B', alive: false }],
        events: [
          died('P'),
          { type: 'bump', unit: 'B', into: { kind: 'tile', tile: 'house', at: at(3, 4) } },
          died('B'),
          { type: 'houseHit', at: at(3, 4), cause: 'bump', glassBefore: 2, glassAfter: 1 },
          { type: 'battleWon', reason: 'survived' },
        ],
      },
    },
    {
      name: 'Shove the beetle sideways',
      rating: 'best',
      actions: [bolt(5, 0), rime(1, 3), move('osric', 4, 3), gust(3, 3), endTurn],
      expect: {
        kills: 1,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: 'won',
        units: [{ id: 'B', alive: true, hp: 1 }],
        events: [
          died('P'),
          { type: 'pushResisted', unit: 'H', reason: 'braced' },
          pushed('B', at(3, 3), at(2, 3), 'W'),
          { type: 'attack', unit: 'B', tiles: [at(2, 4)] },
          { type: 'battleWon', reason: 'survived' },
        ],
      },
    },
  ],
};

const sit8: Situation = {
  id: 8,
  name: 'The Maelstrom pulls',
  appendix: 'H',
  map: map('8', ['gggggh', 'gggggg', 'gggggg', 'gggggg', 'gggggg', 'hggggg'], 'final', 0),
  turn: 3,
  glass: 4,
  units: [
    S(5, 3),
    G(1, 2),
    F(0, 4),
    { id: 'M', def: 'maelstrom', x: 2, y: 2, hp: 3, intent: { kind: 'pull' } },
    beetle('B1', 4, 1, melee(-1, 0)),
    beetle('B2', 5, 1, melee(0, -1)),
  ],
  spawns: [],
  card: calm(), // F-5
  lines: [
    {
      name: 'All-in on the boss',
      rating: 'bad',
      actions: [bolt(3, 3), endTurn],
      expect: {
        kills: 1,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 1,
        outcome: null,
        units: [
          { id: 'M', alive: true, hp: 1 },
          { id: 'osric', alive: false },
          { id: 'B1', alive: false },
        ],
        events: [
          { type: 'eaten', unit: 'B1', by: 'M', from: at(4, 1) },
          { type: 'eaten', unit: 'osric', by: 'M', from: at(1, 2) },
          { type: 'wrightDown', unit: 'osric' },
          house(5, 0),
        ],
      },
    },
    {
      name: 'Step out, hit the boss',
      rating: 'ok',
      actions: [move('osric', 0, 1), bolt(3, 3), endTurn],
      expect: {
        kills: 1,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'M', alive: true, hp: 1 },
          { id: 'osric', alive: true, hp: 3 },
        ],
        events: [{ type: 'eaten', unit: 'B1', by: 'M' }, house(5, 0)],
      },
    },
    {
      name: 'Step out, kill the outlier',
      rating: 'best',
      actions: [move('osric', 0, 1), bolt(5, 1), endTurn],
      expect: {
        kills: 2,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'M', alive: true, hp: 3 },
          { id: 'B1', alive: false },
          { id: 'B2', alive: false },
        ],
        events: [died('B2'), { type: 'eaten', unit: 'B1', by: 'M' }],
      },
    },
  ],
};

const sit9: Situation = {
  id: 9,
  name: 'Same turn, three upgrades',
  appendix: 'I',
  map: map('9', ['ghgggg', 'gwgwwg', 'gwghgg', 'gggggg', 'gggggc', 'ggghgc'], 'battle', 5),
  turn: 1,
  glass: 5,
  units: [
    S(5, 1),
    G(1, 4),
    F(0, 3),
    beetle('B1', 1, 1, melee(0, -1)),
    beetle('B2', 3, 1, melee(0, 1)),
    beetle('B3', 3, 4, melee(0, 1)),
  ],
  spawns: [],
  card: calm(), // F-5
  lines: [
    {
      name: 'Take Arc',
      rating: 'best',
      upgrades: ['arc'],
      actions: [bolt(4, 1), gust(2, 4), endTurn],
      expect: {
        kills: 2,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'B1', alive: false },
          { id: 'B2', alive: false },
          { id: 'B3', alive: true, hp: 1 },
        ],
        events: [
          { type: 'chain', from: at(4, 1), to: at(3, 1), depth: 1, jump: false },
          { type: 'chain', from: at(3, 1), to: at(1, 1), depth: 2, jump: true },
          { type: 'chain', from: at(1, 1), to: at(1, 2), depth: 3, jump: false },
          pushed('B3', at(3, 4), at(4, 4), 'E'),
          { type: 'attack', unit: 'B3', tiles: [at(4, 5)] },
        ],
      },
    },
    {
      name: 'Take Grounded',
      rating: 'bad',
      upgrades: ['grounded'],
      actions: [bolt(4, 1), gust(2, 4), endTurn],
      expect: {
        kills: 1,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'B1', alive: true, hp: 2 },
          { id: 'B2', alive: false },
        ],
        events: [died('B2'), house(1, 0)],
      },
    },
    {
      name: 'Take Squall',
      rating: 'ok',
      upgrades: ['headwind'],
      actions: [bolt(4, 1), gust(2, 4), endTurn],
      expect: {
        kills: 2,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'B2', alive: false },
          { id: 'B3', alive: false },
        ],
        events: [
          pushed('B3', at(3, 4), at(4, 4), 'E'),
          pushed('B3', at(4, 4), at(5, 4), 'E'),
          { type: 'fall', unit: 'B3', at: at(5, 4) },
          house(1, 0),
        ],
      },
    },
  ],
};

export const SITUATIONS: Situation[] = [sit1, sit2, sit3, sit4, sit5, sit6, sit7, sit8, sit9];
