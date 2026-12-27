// enemies21 (R-11.1, R-11.5): the Harpooner, a small Drowned on the Anchor's `line` + `drag`
// attack (data only), and the Raker, a new `sweep` attack kind. Both run on the real content.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from './index';
import type { AlmanacCard, BattleSetup, GameEvent, GameState, Intent } from './types';

const content = loadContent();
const rules = createRules(content);

const calm: AlmanacCard = {
  kind: 'calm',
  wide: false,
  axis: null,
  bands: [],
  dir: null,
  marks: [],
  hide: 0,
};
const OPEN = ['gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg', 'gggggg'];
type U = { id: string; def: string; x: number; y: number; hp?: number; intent?: Intent | null };

function setup(units: U[], rows: string[] = OPEN): GameState {
  const s: BattleSetup = {
    map: {
      id: 'test-board',
      name: 'Test board',
      region: 'rime-fens',
      kind: 'battle',
      rows,
      deploy: [],
      spawnZone: [],
      units: [],
      spawnSchedule: [0],
      turnLimit: 5,
    },
    seed: 'enemies21',
    glass: 7,
    glassMax: 7,
    upgrades: [],
    deck: [{ kind: 'calm', count: 4 }],
    enemyPool: [{ def: 'beetle', weight: 1 }],
    start: { turn: 1, units, spawns: [], card: calm },
  };
  return { version: 1, run: null, battle: rules.newBattle(s) };
}

function endTurn(state: GameState): { state: GameState; events: GameEvent[] } {
  const r = rules.applyAction(state, { type: 'endTurn' });
  return { state: r.state, events: r.events };
}
const unit = (s: GameState, id: string) => s.battle!.units.find((u) => u.id === id);
const hook = (dir: 'N' | 'E' | 'S' | 'W'): Intent => ({
  kind: 'line',
  dir,
  length: 3,
  damage: 1,
  dig: false,
  drag: 1,
});

describe('the Harpooner (enemies21: line + drag, data only)', () => {
  it('is a small Drowned whose line is 3 long and drags 1', () => {
    const d = content.units.harpooner!;
    expect(d.boss).toBe(false);
    expect(d.attack).toEqual({ kind: 'line', length: 3, damage: 1, dig: false, drag: 1 });
  });

  it('hooks the first unit in its line, bites it for 1 and hauls it 1 tile closer', () => {
    const s = setup([
      { id: 'wren', def: 'wren', x: 3, y: 2 },
      { id: 'h1', def: 'harpooner', x: 0, y: 2, intent: hook('E') },
    ]);
    const r = endTurn(s);
    const w = unit(r.state, 'wren')!;
    expect(w.hp).toBe(2);
    expect([w.x, w.y]).toEqual([2, 2]);
    expect(r.events).toContainEqual(expect.objectContaining({ type: 'push', unit: 'wren' }));
  });

  it('stops on the first thing: a Drowned in front shields the hero behind it', () => {
    const s = setup([
      { id: 'wren', def: 'wren', x: 2, y: 2 },
      { id: 'b1', def: 'beetle', x: 1, y: 2, hp: 3, intent: null },
      { id: 'h1', def: 'harpooner', x: 0, y: 2, intent: hook('E') },
    ]);
    const r = endTurn(s);
    expect(unit(r.state, 'wren')!.hp).toBe(3);
    // Bitten for 1, then hauled into the Harpooner: a bump, 2 to each Drowned (R-6.2). The
    // beetle sinks and the Harpooner is hurt by its own catch.
    expect(unit(r.state, 'b1')).toBeUndefined();
    expect(unit(r.state, 'h1')!.hp).toBe(1);
  });

  it('a hero next to it in line takes the bite and a bump: 2 in all', () => {
    const s = setup([
      { id: 'wren', def: 'wren', x: 1, y: 2 },
      { id: 'h1', def: 'harpooner', x: 0, y: 2, intent: hook('E') },
    ]);
    const r = endTurn(s);
    expect(unit(r.state, 'wren')!.hp).toBe(1);
    expect(unit(r.state, 'h1')!.hp).toBe(1);
  });

  it('a house first in line is hit', () => {
    const s = setup(
      [
        { id: 'wren', def: 'wren', x: 5, y: 5 },
        { id: 'h1', def: 'harpooner', x: 0, y: 2, intent: hook('E') },
      ],
      ['gggggg', 'gggggg', 'gghggg', 'gggggg', 'gggggg', 'gggggg'],
    );
    const r = endTurn(s);
    expect(r.events).toContainEqual(expect.objectContaining({ type: 'houseHit' }));
  });

  it('telegraphs a drag line at what it can catch', () => {
    const s = setup([
      { id: 'wren', def: 'wren', x: 5, y: 5 },
      { id: 'h1', def: 'harpooner', x: 0, y: 0, intent: null },
    ]);
    const it = unit(endTurn(s).state, 'h1')!.intent;
    expect(it).toMatchObject({ kind: 'line', length: 3, drag: 1 });
  });

  it('stands on the Sea Wall and the Light from the start', () => {
    for (const id of ['sea-wall', 'the-light']) {
      const setupMap = setupForMap(content, id, { seed: `enemies21/${id}` });
      expect(setupMap.map.units.some((u) => u.def === 'harpooner')).toBe(true);
    }
  });
});

describe('the Raker (enemies21: a new sweep attack, R-11.2)', () => {
  const sweep = (dx: number, dy: number): Intent => ({ kind: 'sweep', dx, dy, damage: 1 });

  it('is a small Drowned with a 1-damage sweep', () => {
    expect(content.units.raker!.attack).toEqual({ kind: 'sweep', damage: 1 });
  });

  it('hits the tile it faces and both beside it, 1 each', () => {
    const s = setup([
      { id: 'wren', def: 'wren', x: 1, y: 3 },
      { id: 'osric', def: 'osric', x: 2, y: 3 },
      { id: 'hesper', def: 'hesper', x: 3, y: 3 },
      { id: 'r1', def: 'raker', x: 2, y: 2, intent: sweep(0, 1) },
    ]);
    const r = endTurn(s);
    const atk = r.events.find((e) => e.type === 'attack');
    expect(atk).toMatchObject({
      tiles: [
        { x: 2, y: 3 },
        { x: 1, y: 3 },
        { x: 3, y: 3 },
      ],
    });
    for (const id of ['wren', 'osric', 'hesper']) {
      const u = unit(r.state, id)!;
      expect(u.hp, id).toBe(content.units[id]!.hp - 1);
    }
  });

  it('a west swing runs down the column: north, then south of the front tile', () => {
    const s = setup([
      { id: 'wren', def: 'wren', x: 0, y: 1 },
      { id: 'r1', def: 'raker', x: 1, y: 2, intent: sweep(-1, 0) },
    ]);
    const r = endTurn(s);
    expect(r.events.find((e) => e.type === 'attack')).toMatchObject({
      tiles: [
        { x: 0, y: 2 },
        { x: 0, y: 1 },
        { x: 0, y: 3 },
      ],
    });
    expect(unit(r.state, 'wren')!.hp).toBe(content.units.wren!.hp - 1);
  });

  it('drops the tiles off the board at an edge', () => {
    const s = setup([
      { id: 'wren', def: 'wren', x: 5, y: 5 },
      { id: 'r1', def: 'raker', x: 0, y: 0, intent: sweep(0, 1) },
    ]);
    const atk = endTurn(s).events.find((e) => e.type === 'attack');
    expect(atk).toMatchObject({
      tiles: [
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ],
    });
  });

  it('hits every house in its swing and its own kind too', () => {
    const s = setup(
      [
        { id: 'wren', def: 'wren', x: 5, y: 5 },
        { id: 'b1', def: 'beetle', x: 3, y: 3, hp: 3, intent: null },
        { id: 'r1', def: 'raker', x: 2, y: 2, intent: sweep(0, 1) },
      ],
      ['gggggg', 'gggggg', 'gggggg', 'ghgggg', 'gggggg', 'gggggg'],
    );
    const r = endTurn(s);
    expect(r.events.filter((e) => e.type === 'houseHit').length).toBe(1);
    expect(unit(r.state, 'b1')!.hp).toBe(2);
  });

  it('frozen, it skips the swing', () => {
    const s = setup([
      { id: 'wren', def: 'wren', x: 2, y: 3 },
      { id: 'r1', def: 'raker', x: 2, y: 2, intent: sweep(0, 1) },
    ]);
    s.battle!.units.find((u) => u.id === 'r1')!.frozen = true;
    const r = endTurn(s);
    expect(unit(r.state, 'wren')!.hp).toBe(content.units.wren!.hp);
  });

  it('aims where its swing catches two heroes rather than one (R-11.4)', () => {
    // Two heroes side by side south of the Raker's reach, one alone to the north. Score: 12 vs 6.
    const s = setup([
      { id: 'wren', def: 'wren', x: 2, y: 5 },
      { id: 'osric', def: 'osric', x: 3, y: 5 },
      { id: 'hesper', def: 'hesper', x: 2, y: 0 },
      { id: 'r1', def: 'raker', x: 2, y: 3, intent: null },
    ]);
    const after = endTurn(s).state;
    const r1 = unit(after, 'r1')!;
    expect(r1.intent?.kind).toBe('sweep');
    const it = r1.intent as Extract<Intent, { kind: 'sweep' }>;
    const front = { x: r1.x + it.dx, y: r1.y + it.dy };
    const hit = [0, -1, 1].map((k) => ({
      x: front.x + k * Math.abs(it.dy),
      y: front.y + k * Math.abs(it.dx),
    }));
    const covers = (x: number, y: number) => hit.some((p) => p.x === x && p.y === y);
    expect(covers(2, 5) && covers(3, 5)).toBe(true);
  });

  it('stands on the Ice Road and Black Ice from the start', () => {
    for (const id of ['ice-road', 'black-ice']) {
      const setupMap = setupForMap(content, id, { seed: `enemies21/${id}` });
      expect(setupMap.map.units.some((u) => u.def === 'raker')).toBe(true);
    }
  });
});
