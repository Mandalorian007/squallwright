// Review lane: the corners of the region bosses' rules, one board each, on the real content.
// Each case also checks the forecast: what the board shows before the turn ends is what happens.

import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { placeSpawnMarks } from './drowned';
import { createRules } from './index';
import type { BattleState, GameEvent, GameState, Intent, MapDef, UpgradeId } from './types';

const content = loadContent();
const rules = createRules(content);
const J = (x: unknown): string => JSON.stringify(x);

interface U {
  id: string;
  def: string;
  x: number;
  y: number;
  hp?: number;
  intent?: Intent | null;
  frozen?: boolean;
}

const WRIGHTS: U[] = [
  { id: 'wren', def: 'wren', x: 0, y: 5 },
  { id: 'osric', def: 'osric', x: 1, y: 5 },
  { id: 'hesper', def: 'hesper', x: 2, y: 5 },
];

function battle(
  rows: string[],
  units: U[],
  o: { turn?: number; wrights?: U[]; upgrades?: UpgradeId[]; kind?: MapDef['kind'] } = {},
): BattleState {
  const all = [...(o.wrights ?? WRIGHTS), ...units];
  const b = rules.newBattle({
    map: {
      id: 'review-unit',
      name: 'Review unit',
      region: 'situations',
      kind: o.kind ?? 'boss',
      rows,
      deploy: [],
      spawnZone: [],
      units: [],
      spawnSchedule: [0],
      turnLimit: 0,
    } as MapDef,
    seed: 'review',
    glass: 5,
    glassMax: 7,
    upgrades: o.upgrades ?? [],
    deck: [{ kind: 'calm', count: 4 }],
    enemyPool: [{ def: 'beetle', weight: 1 }],
    start: {
      turn: o.turn ?? 1,
      units: all.map(({ frozen: _f, ...u }) => u),
      spawns: [],
      card: { kind: 'calm', wide: false, axis: null, bands: [], dir: null, marks: [], hide: 0 },
    },
  });
  for (const u of all) if (u.frozen) b.units.find((x) => x.id === u.id)!.frozen = true;
  return b;
}

/** End the turn; the forecast must have said exactly this (up to the round end). */
function endTurn(b: BattleState): { b: BattleState; events: GameEvent[] } {
  const state: GameState = { version: 1, run: null, battle: b };
  const f = rules.forecastTurn(state);
  const r = rules.applyAction(state, { type: 'endTurn' });
  const cut = r.events.findIndex((e) => e.type === 'step' && e.step === 'roundEnd');
  expect(J(f.events), 'forecast').toBe(J(cut < 0 ? r.events : r.events.slice(0, cut)));
  return { b: r.state.battle!, events: r.events };
}

const unit = (b: BattleState, id: string) => b.units.find((u) => u.id === id);
const of = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

const chain = (dir: 'N' | 'E', drag = 2): Intent => ({
  kind: 'line',
  dir,
  length: 4,
  damage: 1,
  dig: false,
  drag,
  both: true,
});
const idle: Intent = { kind: 'melee', dx: 0, dy: -1, damage: 0 };

// The Anchor at (3,2) covers x 3..4, y 2..3. Its east lane is row 2 from x 5; its west lane row 2
// from x 2 down.
const ROW = (r: string) => ['gggggggg', 'gggggggg', r, 'gggggggg', 'gggggggg', 'gggggggg'];

describe('review: the Anchor, the corners', () => {
  it('an Anchor killed by the bump of its first catch does not throw its second chain', () => {
    const b = battle(ROW('hggggggg'), [
      { id: 'A', def: 'anchor', x: 3, y: 2, hp: 1, intent: chain('E') },
      { id: 'B', def: 'beetle', x: 6, y: 2, intent: null },
    ]);
    const { b: after, events } = endTurn(b);
    expect(unit(after, 'A')).toBeUndefined();
    expect(of(events, 'houseHit')).toEqual([]);
    expect(after.glass).toBe(5);
    expect(after.result).toEqual({ outcome: 'won', reason: 'bossDefeated' });
  });

  it('the first chain is the telegraphed way: west first when the intent says so', () => {
    // `dir` W is never offered by the AI (it offers N and E), but a save may hold any intent.
    const b = battle(ROW('hggggggg'), [
      { id: 'A', def: 'anchor', x: 3, y: 2, intent: { ...chain('E'), dir: 'W' } as Intent },
      { id: 'B', def: 'beetle', x: 6, y: 2, intent: null },
    ]);
    const { events } = endTurn(b);
    const hit = events.findIndex((e) => e.type === 'houseHit');
    const bite = events.findIndex((e) => e.type === 'damage' && e.unit === 'B');
    expect(hit).toBeGreaterThanOrEqual(0);
    expect(bite).toBeGreaterThan(hit);
  });

  it('a frozen wright is caught and dragged, takes nothing, and still shields the house', () => {
    const b = battle(
      ROW('ggggggwh'),
      [{ id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') }],
      {
        wrights: [
          { id: 'wren', def: 'wren', x: 6, y: 2, frozen: true },
          { id: 'osric', def: 'osric', x: 1, y: 5 },
          { id: 'hesper', def: 'hesper', x: 2, y: 5 },
        ],
      },
    );
    const { b: after, events } = endTurn(b);
    // An ice block slides: the drag pulls her into the Anchor (R-6.6). She takes nothing from
    // the bite or the bump; the Anchor takes the bump.
    expect(after.glass).toBe(5);
    expect(unit(after, 'wren')).toMatchObject({ x: 5, y: 2, hp: 3 });
    expect(of(events, 'damage')).toMatchObject([
      { unit: 'wren', amount: 0, mods: ['frozen'] },
      { unit: 'wren', source: 'bump', amount: 0, mods: ['frozen'] },
      { unit: 'A', source: 'bump', amount: 1 },
    ]);
    expect(of(events, 'pushResisted')).toEqual([]);
  });

  it('Shatter: a frozen Drowned caught by the chain takes 3 and thaws; a survivor is dragged', () => {
    const b = battle(ROW('gggggggg'), [
      { id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') },
      { id: 'K', def: 'dredger', x: 7, y: 2, intent: null, frozen: true },
    ]);
    // The Dredger is a boss: thawed by Shatter, it still resists the drag as a boss.
    const { b: after, events } = endTurn(b);
    expect(unit(after, 'K')).toMatchObject({ hp: content.units.dredger!.hp - 3, frozen: false });
    expect(of(events, 'pushResisted')).toMatchObject([{ unit: 'K', reason: 'boss' }]);
  });

  it('a bite that kills drags nothing', () => {
    const b = battle(ROW('gggggggg'), [
      { id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') },
      { id: 'B', def: 'beetle', x: 7, y: 2, hp: 1, intent: null },
    ]);
    const { b: after, events } = endTurn(b);
    expect(unit(after, 'B')).toBeUndefined();
    expect(of(events, 'push')).toEqual([]);
    expect(unit(after, 'A')!.hp).toBe(content.units.anchor!.hp);
  });

  it('a drag across ice slides on into the Anchor: one bump, 1 to each', () => {
    const b = battle(
      ROW('gggggiig'),
      [{ id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') }],
      {
        wrights: [
          { id: 'wren', def: 'wren', x: 7, y: 2 },
          { id: 'osric', def: 'osric', x: 1, y: 5 },
          { id: 'hesper', def: 'hesper', x: 2, y: 5 },
        ],
      },
    );
    const { b: after, events } = endTurn(b);
    expect(of(events, 'push').map((e) => [e.to.x, e.cause])).toEqual([
      [6, 'drag'],
      [5, 'slide'],
    ]);
    expect(unit(after, 'wren')).toMatchObject({ x: 5, y: 2, hp: 1 }); // bite 1, bump 1
    expect(unit(after, 'A')!.hp).toBe(content.units.anchor!.hp - 1);
  });

  it('the chain passes over a mountain; the catch is dragged into it and takes the bump', () => {
    const b = battle(ROW('ggggggMg'), [
      { id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') },
      { id: 'K', def: 'shellback', x: 7, y: 2, intent: null },
    ]);
    // A shellback is braced: it resists. A beetle is not.
    expect(of(endTurn(b).events, 'pushResisted')).toHaveLength(1);
    const b2 = battle(ROW('ggggggMg'), [
      { id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') },
      { id: 'B', def: 'dredger', x: 7, y: 2, intent: null },
    ]);
    expect(of(endTurn(b2).events, 'pushResisted')).toMatchObject([{ reason: 'boss' }]);
    const b3 = battle(
      ROW('ggggggMg'),
      [{ id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') }],
      {
        wrights: [
          { id: 'wren', def: 'wren', x: 7, y: 2 },
          { id: 'osric', def: 'osric', x: 1, y: 5 },
          { id: 'hesper', def: 'hesper', x: 2, y: 5 },
        ],
      },
    );
    const r3 = endTurn(b3);
    expect(of(r3.events, 'bump')).toMatchObject([{ unit: 'wren', into: { kind: 'tile' } }]);
    expect(unit(r3.b, 'wren')).toMatchObject({ x: 7, hp: 1 });
  });

  it('a flier is dragged over a chasm and does not fall', () => {
    const b = battle(ROW('gggggcgg'), [
      { id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') },
      { id: 'S', def: 'siphon', x: 7, y: 2, intent: null },
    ]);
    const { b: after, events } = endTurn(b);
    expect(of(events, 'fall')).toEqual([]);
    expect(of(events, 'push').map((e) => [e.unit, e.to.x, e.cause])).toEqual([
      ['S', 6, 'drag'],
      ['S', 5, 'drag'],
    ]);
    expect(unit(after, 'S')!.hp).toBe(1);
  });

  it('the last wright killed by the first chain loses at once: the second chain never lands', () => {
    const b = battle(
      ROW('hggggggg'),
      [{ id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') }],
      { wrights: [{ id: 'wren', def: 'wren', x: 6, y: 2, hp: 1 }] },
    );
    const { b: after, events } = endTurn(b);
    expect(after.result).toEqual({ outcome: 'lost', reason: 'wrightsDown' });
    expect(of(events, 'houseHit')).toEqual([]);
    expect(events.at(-1)).toEqual({ type: 'battleLost', reason: 'wrightsDown' });
  });

  it('only the lane is caught: units beside the 2x2 on its other row are not', () => {
    // Row 3 is the Anchor's lower row; the east-west lanes run along row 2 only.
    const b = battle(
      ['gggggggg', 'gggggggg', 'gggggggg', 'hggggggh', 'gggggggg', 'gggggggg'],
      [{ id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') }],
    );
    const { b: after } = endTurn(b);
    expect(after.glass).toBe(5);
  });
});

describe('review: rulings pinned', () => {
  it('the chain flies over terrain: rock, mountain, chasm and water do not stop it', () => {
    // East of the Anchor: rock, mountain, then a house. West: water, chasm, then a house.
    const b = battle(ROW('hcwggrMh'), [{ id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') }]);
    const { b: after, events } = endTurn(b);
    expect(of(events, 'houseHit').map((e) => e.at)).toEqual([
      { x: 7, y: 2 },
      { x: 0, y: 2 },
    ]);
    expect(after.glass).toBe(3);
    // The terrain it crossed is as it was.
    const k = (x: number) => after.tiles[2 * after.width + x]!.kind;
    expect([1, 2, 5, 6].map(k)).toEqual(['chasm', 'water', 'rock', 'mountain']);
  });

  it('the chain flies over terrain to a unit behind it, and drags it back into that terrain', () => {
    const b = battle(ROW('gggggrgg'), [
      { id: 'A', def: 'anchor', x: 3, y: 2, intent: chain('E') },
      { id: 'B', def: 'beetle', x: 6, y: 2, hp: 3, intent: null },
    ]);
    const { b: after, events } = endTurn(b);
    expect(of(events, 'damage').filter((e) => e.unit === 'B')[0]).toMatchObject({
      source: 'attack',
      amount: 1,
    });
    // The drag pulls it into the rock it was caught across: the bite, then the bump (2 to a
    // Drowned, R-6.2), and it dies there.
    expect(of(events, 'damage').filter((e) => e.unit === 'B')).toHaveLength(2);
    expect(unit(after, 'B')).toBeUndefined();
  });

  // R-10.4/10.5: the boss win is checked after the Drowned step, not inside it.
  const lastStand = (glass: number) => {
    const b = battle(
      ['hggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [
        { id: 'A', def: 'anchor', x: 3, y: 2, hp: 1, intent: chain('E') },
        { id: 'B', def: 'beetle', x: 6, y: 2, intent: null },
        { id: 'K', def: 'beetle', x: 1, y: 0, intent: { kind: 'melee', dx: -1, dy: 0, damage: 1 } },
      ],
    );
    b.glass = glass;
    return endTurn(b);
  };

  it('a boss that dies in the Drowned step does not stop the Drowned still to act', () => {
    const { b: after, events } = lastStand(5);
    const died = events.findIndex((e) => e.type === 'death' && e.unit === 'A');
    const hit = events.findIndex((e) => e.type === 'houseHit');
    expect(died).toBeGreaterThan(-1);
    expect(hit).toBeGreaterThan(died);
    expect(after.glass).toBe(4);
    expect(after.result).toEqual({ outcome: 'won', reason: 'bossDefeated' });
  });

  it('and they can still empty the glass: the battle is lost though the boss is dead', () => {
    const { b: after, events } = lastStand(1);
    expect(unit(after, 'A')).toBeUndefined();
    expect(after.glass).toBe(0);
    expect(after.result).toEqual({ outcome: 'lost', reason: 'glassEmpty' });
    expect(of(events, 'battleWon')).toEqual([]);
  });
});

describe('review: the Dredger, the corners', () => {
  const dig = (dir: 'N' | 'E' | 'S' | 'W', length = 4): Intent => ({
    kind: 'line',
    dir,
    length,
    damage: 1,
    dig: true,
  });

  it('digs ground only: houses are hit and stand, ice, rock and water are left, wet is cleared', () => {
    const b = battle(
      ['gggggggg', 'ggihrwgg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [{ id: 'D', def: 'dredger', x: 1, y: 1, intent: dig('E') }],
    );
    const { b: after, events } = endTurn(b);
    const row = [2, 3, 4, 5].map((x) => after.tiles[1 * 8 + x]!.kind);
    expect(row).toEqual(['ice', 'house', 'rock', 'water']);
    expect(after.glass).toBe(4);
    expect(of(events, 'tile')).toEqual([]);
  });

  it('digs under whoever stands in the line: each takes 1 and is left standing in water', () => {
    const b = battle(
      ['gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [
        { id: 'D', def: 'dredger', x: 1, y: 1, intent: dig('E') },
        { id: 'B', def: 'beetle', x: 3, y: 1, hp: 2, intent: null },
      ],
      {
        wrights: [
          { id: 'wren', def: 'wren', x: 2, y: 1 },
          { id: 'osric', def: 'osric', x: 5, y: 1, hp: 1 },
          { id: 'hesper', def: 'hesper', x: 6, y: 1 },
        ],
      },
    );
    const { b: after, events } = endTurn(b);
    expect([2, 3, 4, 5, 6].map((x) => after.tiles[1 * 8 + x]!.kind)).toEqual([
      'water',
      'water',
      'water',
      'water',
      'ground',
    ]);
    expect(unit(after, 'wren')!.hp).toBe(2);
    expect(unit(after, 'B')!.hp).toBe(1);
    expect(unit(after, 'osric')).toBeUndefined();
    expect(unit(after, 'hesper')!.hp).toBe(3);
    expect(of(events, 'mired')).toEqual([]);
  });

  it('a line off the board digs what is on it and stops', () => {
    const b = battle(
      ['gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [{ id: 'D', def: 'dredger', x: 6, y: 1, intent: dig('E', 5) }],
    );
    const { events } = endTurn(b);
    expect(of(events, 'tile').map((e) => e.at)).toEqual([{ x: 7, y: 1 }]);
  });

  it('a frozen Dredger does not dig', () => {
    const b = battle(
      ['gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [{ id: 'D', def: 'dredger', x: 1, y: 1, intent: dig('E'), frozen: true }],
    );
    const { events } = endTurn(b);
    expect(of(events, 'tile')).toEqual([]);
    expect(of(events, 'attackSkipped')).toMatchObject([{ unit: 'D', reason: 'frozen' }]);
  });
});

describe('review: the Choir, the corners', () => {
  const song = (x: number, y: number, frost: boolean): Intent => ({ kind: 'flood', x, y, frost });

  it('frost leaves fliers, bosses and those already frozen as they are, and ices under a flier', () => {
    const b = battle(
      ['gggggggg', 'gwwggggg', 'gwwggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [
        { id: 'C', def: 'singer', x: 4, y: 4, intent: song(1, 1, true) },
        { id: 'S', def: 'siphon', x: 1, y: 1, intent: null },
        { id: 'D', def: 'dredger', x: 2, y: 1, intent: null },
        { id: 'B', def: 'beetle', x: 1, y: 2, intent: idle, frozen: true },
      ],
      {
        turn: 2,
        wrights: [
          { id: 'wren', def: 'wren', x: 2, y: 2 },
          { id: 'osric', def: 'osric', x: 6, y: 5 },
          { id: 'hesper', def: 'hesper', x: 7, y: 5 },
        ],
      },
    );
    const { b: after, events } = endTurn(b);
    expect(of(events, 'freeze').map((e) => e.unit)).toEqual(['wren']);
    const k = (x: number, y: number) => after.tiles[y * 8 + x]!.kind;
    // Under the flier: ice. Under the other boss: still water.
    expect([k(1, 1), k(2, 1), k(1, 2), k(2, 2)]).toEqual(['ice', 'water', 'ice', 'ice']);
  });

  it('a Drowned frozen by the song before its turn to act does not attack this turn', () => {
    // Bosses act first, so the beetle in the song is frozen when its own attack comes up.
    const b = battle(
      ['gggggggg', 'gwhggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [
        { id: 'C', def: 'singer', x: 4, y: 4, intent: song(0, 0, true) },
        { id: 'B', def: 'beetle', x: 1, y: 1, intent: { kind: 'melee', dx: 1, dy: 0, damage: 1 } },
      ],
      { turn: 2 },
    );
    const { b: after, events } = endTurn(b);
    expect(of(events, 'attackSkipped')).toMatchObject([{ unit: 'B', reason: 'frozen' }]);
    expect(after.glass).toBe(5);
  });

  it('a wright frozen by the song stays frozen through the next turn, shielded, then thaws', () => {
    const b = battle(
      ['gggggggg', 'gwwggggg', 'gwwggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [
        { id: 'C', def: 'singer', x: 5, y: 3, intent: song(1, 1, true) },
        { id: 'B', def: 'beetle', x: 3, y: 2, intent: null },
      ],
      {
        turn: 2,
        wrights: [
          { id: 'wren', def: 'wren', x: 2, y: 2 },
          { id: 'osric', def: 'osric', x: 6, y: 5 },
          { id: 'hesper', def: 'hesper', x: 7, y: 5 },
        ],
      },
    );
    const sung = endTurn(b);
    // The round end that follows the song does not thaw her.
    expect(of(sung.events, 'freeze')).toMatchObject([{ unit: 'wren', cause: 'frost' }]);
    expect(of(sung.events, 'thaw')).toEqual([]);
    const held = sung.b;
    expect(held.turn).toBe(3);
    expect(unit(held, 'wren')!.frozen).toBe(true);
    // The whole of the next player turn: she can neither move nor act.
    const legal = rules.legalActions({ version: 1, run: null, battle: held });
    expect(legal.filter((a) => 'unit' in a && a.unit === 'wren')).toEqual([]);
    expect(legal.some((a) => a.type === 'move' && a.unit === 'osric')).toBe(true);
    for (const a of [
      { type: 'move', unit: 'wren', to: { x: 2, y: 3 } },
      { type: 'ability', unit: 'wren', ability: 'bolt', target: { x: 3, y: 2 } },
    ])
      expect(() => rules.applyAction({ version: 1, run: null, battle: held }, a as never)).toThrow(
        RangeError,
      );
    // Still shielded: the beetle beside her swings and she takes nothing.
    Object.assign(unit(held, 'B')!, {
      x: 3,
      y: 2,
      intent: { kind: 'melee', dx: -1, dy: 0, damage: 1 },
    });
    const next = endTurn(held);
    const hits = of(next.events, 'damage').filter((e) => e.unit === 'wren');
    expect(hits).toMatchObject([{ amount: 0, mods: ['frozen'] }]);
    // She thaws at the end of that turn, and is free on the one after.
    expect(of(next.events, 'thaw')).toMatchObject([{ unit: 'wren', cause: 'roundEnd' }]);
    const free = next.b;
    expect(unit(free, 'wren')).toMatchObject({ frozen: false, hp: 3 });
    expect(unit(free, 'wren')).not.toHaveProperty('iceHolds');
    const after = rules.legalActions({ version: 1, run: null, battle: free });
    expect(after.some((a) => a.type === 'move' && a.unit === 'wren')).toBe(true);
  });

  it('the song holds wrights only: a Drowned it freezes thaws at the end of the same turn', () => {
    const b = battle(
      ['gggggggg', 'gwwggggg', 'gwwggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [
        { id: 'C', def: 'singer', x: 5, y: 3, intent: song(1, 1, true) },
        { id: 'B', def: 'beetle', x: 1, y: 1, intent: null },
      ],
      { turn: 2 },
    );
    const { b: after, events } = endTurn(b);
    expect(of(events, 'thaw')).toMatchObject([{ unit: 'B', cause: 'roundEnd' }]);
    expect(unit(after, 'B')!.frozen).toBe(false);
  });

  it('Rime and the Frost card are as before: a wright they freeze thaws at the round end', () => {
    const b = battle(
      ['gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [{ id: 'C', def: 'singer', x: 5, y: 3, intent: null }],
      { wrights: [...WRIGHTS.slice(1), { id: 'wren', def: 'wren', x: 0, y: 5, frozen: true }] },
    );
    const { b: after, events } = endTurn(b);
    expect(of(events, 'thaw')).toMatchObject([{ unit: 'wren', cause: 'roundEnd' }]);
    expect(unit(after, 'wren')!.frozen).toBe(false);
  });
});

describe('review: spawnCycle and spawnCap', () => {
  const zone = [0, 1, 2, 3, 4, 5, 6, 7].map((x) => ({ x, y: 0 }));
  const open = () => {
    const b = battle(
      ['gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg'],
      [{ id: 'A', def: 'anchor', x: 3, y: 2, intent: null }],
    );
    b.spawnZone = zone;
    return b;
  };
  const turns = (b: BattleState, n: number): string[] => {
    const out: string[] = [];
    let state: GameState = { version: 1, run: null, battle: b };
    for (let i = 0; i < n && state.battle!.phase === 'player'; i++) {
      const before = state.battle!;
      const r = rules.applyAction(state, { type: 'endTurn' });
      const surfaced = of(r.events, 'surface').map((e) => `${e.at.x},${e.at.y}`);
      // Every mark that was on the board surfaces (nothing stands on the top row here).
      expect(surfaced).toEqual(before.spawns.map((m) => `${m.x},${m.y}`));
      const after = r.state.battle!;
      const marked = of(r.events, 'spawnMarked').flatMap((e) =>
        e.marks.map((m) => `${m.x},${m.y}`),
      );
      expect(marked).toEqual(after.spawns.map((m) => `${m.x},${m.y}`));
      out.push(`${after.turn}:${after.spawns.length}`);
      // Clear the board of the newcomers so the cap never bites in the cycle test.
      state = {
        version: 1,
        run: null,
        battle: { ...after, units: after.units.filter((u) => u.def !== 'beetle') },
      };
    }
    return out;
  };

  it('the cycle follows the schedule turn by turn, and marks placed are the marks surfaced', () => {
    const b = open();
    b.spawnSchedule = [0, 2];
    b.spawnCycle = [0, 1, 1];
    // endTurn on turn 1 begins turn 2 (schedule 2), then the cycle from turn 3.
    expect(turns(b, 7)).toEqual(['2:2', '3:0', '4:1', '5:1', '6:0', '7:1', '8:1']);
  });

  it('the same seed places the same marks; the cap counts the living, turn after turn', () => {
    const run = () => {
      const b = open();
      b.spawnSchedule = [0, 3];
      b.spawnCycle = [3];
      b.spawnCap = 4;
      let state: GameState = { version: 1, run: null, battle: b };
      const seen: string[] = [];
      for (let i = 0; i < 6 && state.battle!.phase === 'player'; i++) {
        state = rules.applyAction(state, { type: 'endTurn' }).state;
        const s = state.battle!;
        const living = s.units.filter((u) => u.def === 'beetle').length;
        expect(living + s.spawns.length).toBeLessThanOrEqual(4);
        seen.push(`${living}+${s.spawns.map((m) => `${m.x},${m.y}`).join('|')}`);
      }
      return seen;
    };
    const a = run();
    expect(a).toEqual(run());
    // Three, then one more to the cap of four; after that only what the Anchor's chain kills is
    // replaced, so the schedule's three never come again.
    const marks = a.map((x) => x.split('+')[1]!.split('|').filter(Boolean).length);
    expect(marks.slice(0, 2)).toEqual([3, 1]);
    expect(Math.max(...marks.slice(2))).toBeLessThan(3);
  });

  it('a cap already met places nothing and draws nothing from the spawn dice', () => {
    const b = open();
    b.spawnSchedule = [2];
    b.spawnCap = 0;
    const dice = J(b.rng.spawn);
    placeSpawnMarks({ c: content, s: b, ev: [] });
    expect(b.spawns).toEqual([]);
    expect(J(b.rng.spawn)).toBe(dice);
  });

  it('a mark hidden by Fog still counts toward the cap', () => {
    const b = open();
    b.spawnSchedule = [3];
    b.spawnCap = 2;
    b.spawns = [{ x: 0, y: 0, def: 'beetle', hidden: true }];
    placeSpawnMarks({ c: content, s: b, ev: [] });
    expect(b.spawns).toHaveLength(2);
  });
});
