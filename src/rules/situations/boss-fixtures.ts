// The region bosses' situations (R-12.x proposals, docs/archive/workstreams/bosses.md), in the shape of
// the nine situations: one board per boss, three lines each, run against the real content.

import type { Action, Coord, GameEvent, Intent, MapDef } from '../types';
import type { Situation, SituationUnit } from './fixtures';

const at = (x: number, y: number): Coord => ({ x, y });

function map(id: string, rows: string[]): MapDef {
  return {
    id: `boss-situation-${id}`,
    name: `Boss situation ${id}`,
    region: 'situations',
    kind: 'boss',
    rows,
    deploy: [],
    spawnZone: [],
    units: [],
    spawnSchedule: [0],
    turnLimit: 0,
  };
}

const calm = {
  kind: 'calm' as const,
  wide: false,
  axis: null,
  bands: [],
  dir: null,
  marks: [],
  hide: 0,
};

const S = (x: number, y: number): SituationUnit => ({ id: 'wren', def: 'wren', x, y });
const G = (x: number, y: number): SituationUnit => ({ id: 'osric', def: 'osric', x, y });
const F = (x: number, y: number): SituationUnit => ({ id: 'hesper', def: 'hesper', x, y });
// A beetle here starts wounded at 2 HP (of 3), as in the nine situations, so one bolt kills it.
const unit = (id: string, def: string, x: number, y: number, intent: Intent): SituationUnit => ({
  id,
  def,
  x,
  y,
  ...(def === 'beetle' ? { hp: 2 } : {}),
  intent,
});

const move = (unit: string, x: number, y: number): Action => ({ type: 'move', unit, x, y });
const cast = (unit: string, ability: 'bolt' | 'gust' | 'rime', x: number, y: number): Action => ({
  type: 'ability',
  unit,
  ability,
  x,
  y,
});
const bolt = (x: number, y: number) => cast('wren', 'bolt', x, y);
const gust = (x: number, y: number) => cast('osric', 'gust', x, y);
const rime = (x: number, y: number) => cast('hesper', 'rime', x, y);
const endTurn: Action = { type: 'endTurn' };
const house = (x: number, y: number): Partial<GameEvent> => ({ type: 'houseHit', at: at(x, y) });

// ---------------------------------------------------------------------------------------------
// The Dredger: its own channel is the wire that reaches it.
// ---------------------------------------------------------------------------------------------

/**
 *   x 0 1 2 3 4 5
 * y0  g g g g g g
 * y1  g g F g g g      F Hesper (2,1)
 * y2  S w D w B g      S Wren (0,2), D Dredger in the leat (2,2), B beetle wading (4,2)
 * y3  g g g g g g
 * y4  g g h g G g      house (2,4), G Osric (4,4)
 * y5  g g g g g g
 *
 * The Dredger telegraphs its content line (4 long) south for 1 that digs: (2,3), the house at
 * (2,4), (2,5); the fourth tile is off this 6x6 board.
 */
const dredger: Situation = {
  id: 101,
  name: 'Bolt the channel',
  appendix: 'R-11.7d Dredger',
  map: map('dredger', ['gggggg', 'gggggg', 'gwwwwg', 'gggggg', 'gghggg', 'gggggg']),
  turn: 1,
  glass: 5,
  units: [
    S(0, 2),
    F(2, 1),
    G(4, 4),
    unit('D', 'dredger', 2, 2, { kind: 'line', dir: 'S', length: 4, damage: 1, dig: true }),
    unit('B', 'beetle', 4, 2, { kind: 'melee', dx: 1, dy: 0, damage: 1 }),
  ],
  spawns: [],
  card: calm,
  lines: [
    {
      name: 'Bolt the leat',
      rating: 'ok',
      actions: [bolt(1, 2), endTurn],
      expect: {
        kills: 1,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'D', alive: true, hp: 3 },
          { id: 'B', alive: false },
        ],
        events: [
          { type: 'chain', to: at(2, 2), depth: 1 },
          { type: 'damage', unit: 'D', amount: 2 },
          { type: 'death', unit: 'B' },
          { type: 'tile', at: at(2, 3), from: 'ground', to: 'water', cause: 'dig' },
          house(2, 4),
        ],
      },
    },
    {
      name: 'Freeze it first: the ice breaks the wire',
      rating: 'bad',
      actions: [rime(2, 2), bolt(1, 2), endTurn],
      expect: {
        kills: 0,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'D', alive: true, hp: 3 },
          { id: 'B', alive: true, hp: 2 },
        ],
        events: [
          { type: 'damage', unit: 'D', source: 'rime', amount: 2 },
          { type: 'attackSkipped', unit: 'D', reason: 'frozen' },
        ],
      },
    },
    {
      name: 'Bolt the leat, then freeze it',
      rating: 'best',
      actions: [bolt(1, 2), rime(2, 2), endTurn],
      expect: {
        kills: 1,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'D', alive: true, hp: 1 },
          { id: 'B', alive: false },
        ],
        events: [
          { type: 'damage', unit: 'D', amount: 2 },
          { type: 'damage', unit: 'D', source: 'rime', amount: 2 },
          { type: 'freeze', unit: 'D', cause: 'rime' },
          { type: 'attackSkipped', unit: 'D', reason: 'frozen' },
        ],
      },
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// The Anchor: it throws its chain both ways along one axis and catches the first thing on each
// side (bosstune R-12.2x amendment). Feed it a Drowned; never stand where a drag crosses a chasm.
// ---------------------------------------------------------------------------------------------

/** The Anchor's two-way chain as the content telegraphs it, at full strength (not wounded). */
const chain = (dir: 'N' | 'E'): Intent => ({
  kind: 'line',
  dir,
  length: 4,
  damage: 1,
  dig: false,
  drag: 2,
  both: true,
});

/**
 *   x 0 1 2 3 4 5
 * y0  g g G g g g      G Osric (2,0)
 * y1  g g B g g g      B beetle (2,1), swinging north at Osric
 * y2  h g g A A g      house (0,2); A the Anchor (3,2), size 2, at 10 HP
 * y3  g g g A A g
 * y4  g g g g g g
 * y5  g g g S g F      S Wren (3,5), F Hesper (5,5)
 *
 * The chain runs east along row 2 (nothing there) and west: (2,2), (1,2), the house at (0,2).
 * It bites for 1 and drags 2.
 */
const anchor: Situation = {
  id: 102,
  name: 'Feed the chain',
  appendix: 'R-11.7e Anchor',
  map: map('anchor', ['gggggg', 'gggggg', 'hggggg', 'gggggg', 'gggggg', 'gggggg']),
  turn: 1,
  glass: 5,
  units: [
    G(2, 0),
    S(3, 5),
    F(5, 5),
    { ...unit('A', 'anchor', 3, 2, chain('E')), hp: 10 },
    unit('B', 'beetle', 2, 1, { kind: 'melee', dx: 0, dy: -1, damage: 1 }),
  ],
  spawns: [],
  card: calm,
  lines: [
    {
      name: 'Bolt it and let the chain land',
      rating: 'bad',
      actions: [bolt(3, 3), endTurn],
      expect: {
        kills: 0,
        glassLost: 1,
        wrightDamage: 1,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'A', alive: true, hp: 8 },
          { id: 'osric', alive: true, hp: 2 },
        ],
        events: [{ type: 'damage', unit: 'A', amount: 2 }, house(0, 2)],
      },
    },
    {
      name: 'Stand Osric in the chain',
      rating: 'ok',
      actions: [move('osric', 1, 2), bolt(3, 3), endTurn],
      expect: {
        kills: 0,
        glassLost: 0,
        wrightDamage: 2,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'A', alive: true, hp: 7 },
          { id: 'osric', alive: true, hp: 1 },
        ],
        events: [
          { type: 'damage', unit: 'osric', amount: 1, source: 'attack' },
          { type: 'push', unit: 'osric', from: at(1, 2), to: at(2, 2), dir: 'E', cause: 'drag' },
          { type: 'bump', unit: 'osric', dir: 'E' },
          { type: 'damage', unit: 'A', amount: 1, source: 'bump' },
        ],
      },
    },
    {
      name: 'Gust the beetle into the chain',
      rating: 'best',
      actions: [gust(2, 1), bolt(3, 3), endTurn],
      expect: {
        kills: 1,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        // Gust's hit leaves the beetle on 1, so the chain's bite kills it before the drag: the
        // chain is spent on a Drowned and never reaches the house.
        units: [
          { id: 'A', alive: true, hp: 8 },
          { id: 'B', alive: false },
        ],
        events: [
          { type: 'damage', unit: 'B', amount: 1, source: 'gust' },
          { type: 'push', unit: 'B', from: at(2, 1), to: at(2, 2), dir: 'S', cause: 'gust' },
          { type: 'damage', unit: 'B', amount: 1, source: 'attack' },
          { type: 'death', unit: 'B' },
        ],
      },
    },
  ],
};

/**
 *   x 0 1 2 3 4 5 6 7
 * y0  g g g g g g g g
 * y1  g F g g g g g g      F Hesper (1,1)
 * y2  h g g A A c g h      houses (0,2) and (7,2); A the Anchor (3,2) at 10 HP; chasm (5,2)
 * y3  g S g A A g B g      S Wren (1,3); B beetle (6,3)
 * y4  g g g g g g G g      G Osric (6,4)
 * y5  g g g g g g g g
 *
 * The Anchor throws east and west along row 2. East: over the chasm to (6,2), then the house at
 * (7,2). West: (2,2), (1,2), the house at (0,2). Two houses, two chains: one body will not do.
 * The Anchor can't be frozen; whatever it catches east is dragged over the chasm and falls.
 */
const anchorBoth: Situation = {
  id: 104,
  name: 'Both ways at once',
  appendix: 'R-11.7e Anchor',
  map: map('anchor-both', ['gggggggg', 'gggggggg', 'hggggcgh', 'gggggggg', 'gggggggg', 'gggggggg']),
  turn: 1,
  glass: 5,
  units: [
    S(1, 3),
    F(1, 1),
    G(6, 4),
    { ...unit('A', 'anchor', 3, 2, chain('E')), hp: 10 },
    unit('B', 'beetle', 6, 3, { kind: 'melee', dx: 1, dy: 0, damage: 1 }),
  ],
  spawns: [],
  card: calm,
  lines: [
    {
      name: 'Just bolt it: both chains land',
      rating: 'bad',
      actions: [bolt(3, 3), endTurn],
      expect: {
        kills: 0,
        glassLost: 2,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'A', alive: true, hp: 8 },
          { id: 'B', alive: true, hp: 2 },
        ],
        events: [{ type: 'damage', unit: 'A', amount: 2 }, house(7, 2), house(0, 2)],
      },
    },
    {
      name: 'Gust the beetle into the east chain',
      rating: 'ok',
      actions: [gust(6, 3), bolt(3, 3), endTurn],
      expect: {
        kills: 1,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'A', alive: true, hp: 8 },
          { id: 'B', alive: false },
        ],
        // Gust's hit leaves the beetle on 1: the east bite kills it before any drag.
        events: [
          { type: 'damage', unit: 'B', amount: 1, source: 'gust' },
          { type: 'push', unit: 'B', from: at(6, 3), to: at(6, 2), dir: 'N', cause: 'gust' },
          { type: 'damage', unit: 'B', amount: 1, source: 'attack' },
          { type: 'death', unit: 'B' },
          house(0, 2),
        ],
      },
    },
    {
      name: 'Feed the east chain, and hold the west one with ice',
      rating: 'best',
      actions: [gust(6, 3), move('wren', 1, 2), bolt(3, 2), rime(1, 2), endTurn],
      expect: {
        kills: 1,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        // Frozen Wren is something the chain can't hurt: it drags her into the Anchor, she takes
        // nothing, and the Anchor takes the bump. The west house is never reached.
        units: [
          { id: 'A', alive: true, hp: 7 },
          { id: 'B', alive: false },
          { id: 'wren', alive: true, hp: 3 },
        ],
        events: [
          { type: 'freeze', unit: 'wren', cause: 'rime' },
          { type: 'death', unit: 'B' },
          { type: 'damage', unit: 'wren', amount: 0, mods: ['frozen'] },
          { type: 'push', unit: 'wren', from: at(1, 2), to: at(2, 2), dir: 'E', cause: 'drag' },
          { type: 'bump', unit: 'wren', dir: 'E' },
          { type: 'damage', unit: 'A', amount: 1, source: 'bump' },
        ],
      },
    },
  ],
};

// ---------------------------------------------------------------------------------------------
// The Choir: water links the singers; strike while they're linked, then stop the flood.
// ---------------------------------------------------------------------------------------------

/**
 *   x 0 1 2 3 4 5
 * y0  h g g g g g      house (0,0)
 * y1  g F g g g g      F Hesper (1,1)
 * y2  g C w w C g      C singers (1,2) and (4,2), linked by the pool
 * y3  g g g g g g
 * y4  g g g g C g      the third singer (4,4), alone in its puddle
 * y5  g S g g G g      S Wren (1,5), G Osric (4,5)
 *
 * Turn 1 is a flood turn: C1 floods the house's 2x2, C2 floods (4,3)-(5,4), which links C3.
 */
const choir: Situation = {
  id: 103,
  name: 'Strike while they are linked',
  appendix: 'R-11.7f Choir',
  map: map('choir', ['hggggg', 'gggggg', 'gwwwwg', 'gggggg', 'ggggwg', 'gggggg']),
  turn: 1,
  glass: 5,
  units: [
    S(1, 5),
    F(1, 1),
    G(4, 5),
    unit('C1', 'singer', 1, 2, { kind: 'flood', x: 0, y: 0 }),
    unit('C2', 'singer', 4, 2, { kind: 'flood', x: 4, y: 3 }),
    unit('C3', 'singer', 4, 4, { kind: 'flood', x: 2, y: 3 }),
  ],
  spawns: [],
  card: calm,
  lines: [
    {
      name: 'Bolt the pool',
      rating: 'ok',
      actions: [bolt(1, 2), endTurn],
      expect: {
        kills: 0,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'C1', alive: true, hp: 6 },
          { id: 'C2', alive: true, hp: 6 },
          { id: 'C3', alive: true, hp: 8 },
        ],
        events: [
          { type: 'chain', to: at(4, 2), depth: 3 },
          house(0, 0),
          { type: 'tile', at: at(4, 3), from: 'ground', to: 'water', cause: 'flood' },
        ],
      },
    },
    {
      // The ice is a block, so the bolt can't run the pool to C2; it shatters C1 instead, which
      // thaws it, and the thawed singer floods the house.
      name: 'Freeze the house-singer first: the shatter thaws it',
      rating: 'bad',
      actions: [rime(1, 2), bolt(1, 2), endTurn],
      expect: {
        kills: 0,
        glassLost: 1,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'C1', alive: true, hp: 2 },
          { id: 'C2', alive: true, hp: 8 },
        ],
        events: [
          { type: 'damage', unit: 'C1', source: 'rime', amount: 2 },
          { type: 'damage', unit: 'C1', amount: 4, mods: ['shatter'] },
          { type: 'thaw', unit: 'C1', cause: 'shatter' },
          house(0, 0),
        ],
      },
    },
    {
      name: 'Bolt the pool, then freeze the house-singer',
      rating: 'best',
      actions: [bolt(1, 2), rime(1, 2), endTurn],
      expect: {
        kills: 0,
        glassLost: 0,
        wrightDamage: 0,
        wrightsDown: 0,
        outcome: null,
        units: [
          { id: 'C1', alive: true, hp: 4 },
          { id: 'C2', alive: true, hp: 6 },
          { id: 'C3', alive: true, hp: 8 },
        ],
        events: [
          { type: 'damage', unit: 'C2', amount: 2 },
          { type: 'damage', unit: 'C1', source: 'rime', amount: 2 },
          { type: 'attackSkipped', unit: 'C1', reason: 'frozen' },
        ],
      },
    },
  ],
};

export const BOSS_SITUATIONS: Situation[] = [dredger, anchor, anchorBoth, choir];
