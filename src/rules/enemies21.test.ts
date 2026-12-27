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
