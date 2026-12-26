import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import type { GameState } from '../rules/types';
import { migrateCasualState } from './save-migration-casual';

const content = loadContent();
const rules = createRules(content);

/** A pre-D-032 run: 7-mark glass and two battles plus the boss in each of the first regions. */
function oldRun(battleIndex: number, glass: number, region = 'gale-cliffs'): GameState {
  const g = rules.newRun({ seed: 'old', mode: 'standard', date: null });
  const run = g.run!;
  run.glass = glass;
  run.glassMax = 7;
  run.region = region as never;
  run.battleIndex = battleIndex;
  run.stage = 'reward';
  for (const id of Object.keys(run.regionMaps)) {
    const list = run.regionMaps[id]!;
    const boss = list[list.length - 1]!;
    if (content.regions[id]!.battles > 0) run.regionMaps[id] = ['m1', 'm2', boss] as never;
  }
  return g;
}

describe('casual save migration (D-032)', () => {
  it('lifts the glass to the new max, keeping what was lost', () => {
    const g = migrateCasualState(content, rules, oldRun(0, 4))!;
    const max = rules.newRun({ seed: 'x', mode: 'standard', date: null }).run!.glassMax;
    expect(g.run!.glassMax).toBe(max);
    expect(g.run!.glass).toBe(Math.min(max, 4 + max - 7));
  });

  it('cuts each region to one battle and its boss, keeping the battle at hand', () => {
    const boss = content.regions['gale-cliffs']!.bossMap;
    // Won the first of three: the boss is next.
    let g = migrateCasualState(content, rules, oldRun(0, 7))!;
    expect(g.run!.regionMaps['gale-cliffs']).toEqual(['m1', boss]);
    expect(g.run!.battleIndex).toBe(0);
    // On the second: it becomes the region's one battle, and the boss still follows.
    g = migrateCasualState(content, rules, oldRun(1, 7))!;
    expect(g.run!.regionMaps['gale-cliffs']).toEqual(['m2', boss]);
    expect(g.run!.battleIndex).toBe(0);
    // At the boss: still the boss.
    g = migrateCasualState(content, rules, oldRun(2, 7))!;
    expect(g.run!.regionMaps['gale-cliffs']).toEqual(['m1', boss]);
    expect(g.run!.battleIndex).toBe(1);
  });

  it('grows the Reedwater to its three lesson battles before the boss (flow15)', () => {
    const def = content.regions.reedwater!;
    const boss = def.bossMap;
    // A run saved with one Reedwater battle and the boss, that battle just won.
    const one = (battleIndex: number) => {
      const g = rules.newRun({ seed: 'short', mode: 'standard', date: null });
      g.run!.region = 'reedwater';
      g.run!.battleIndex = battleIndex;
      g.run!.stage = 'reward';
      g.run!.regionMaps.reedwater = ['millrace', boss];
      return g;
    };
    let g = migrateCasualState(content, rules, one(0))!;
    const list = g.run!.regionMaps.reedwater!;
    expect(list).toHaveLength(def.battles + 1);
    expect(list[0]).toBe('millrace');
    expect(list.at(-1)).toBe(boss);
    expect(new Set(list).size).toBe(list.length);
    expect(g.run!.battleIndex).toBe(0);
    // Standing on the boss: still the boss.
    g = migrateCasualState(content, rules, one(1))!;
    expect(g.run!.regionMaps.reedwater![g.run!.battleIndex]).toBe(boss);
  });

  it('leaves a new run alone', () => {
    expect(
      migrateCasualState(content, rules, rules.newRun({ seed: 'n', mode: 'standard', date: null })),
    ).toBeNull();
  });
});

/** A pre-D-032 save in the middle of a run battle: 4 of 7 glass, player phase of turn 1. */
function oldMidBattle(): GameState {
  let g = rules.newRun({ seed: 'old-mid', mode: 'standard', date: null });
  g = rules.applyAction(g, { type: 'chooseRegion', region: 'reedwater' }).state;
  g = rules.autoDeploy(g);
  const b = g.battle!;
  g.run!.glass = 4;
  g.run!.glassMax = 7;
  b.glass = 4;
  b.glassMax = 7;
  // The turn's snapshot was taken by the old build, so it carries the old glass too.
  b.turnStart = { ...b.turnStart!, glass: 4, glassMax: 7 };
  return g;
}

describe('casual save migration (D-032): a battle in progress', () => {
  // Restart turn and step Undo rebuild the battle from turnStart, so it is lifted too.
  it('Restart turn after migrating a mid-battle save keeps the migrated hearts', () => {
    const g = migrateCasualState(content, rules, oldMidBattle())!;
    expect(g.battle!.glass).toBe(7);
    expect(g.battle!.glassMax).toBe(10);
    expect(g.battle!.turnStart!.glass).toBe(7);
    expect(g.battle!.turnStart!.glassMax).toBe(10);
    const move = rules.legalActions(g).find((a) => a.type === 'move')!;
    let s = rules.applyAction(g, move).state;
    s = rules.applyAction(s, { type: 'rewind' }).state;
    expect(s.battle!.glassMax).toBe(10);
    expect(s.battle!.glass).toBe(7);
  });

  it('Undo after migrating a mid-battle save keeps the migrated hearts', () => {
    const g = migrateCasualState(content, rules, oldMidBattle())!;
    const move = rules.legalActions(g).find((a) => a.type === 'move')!;
    const s = rules.undoAction(rules.applyAction(g, move).state);
    expect(s.battle!.glass).toBe(7);
    expect(s.battle!.glassMax).toBe(10);
  });
});
