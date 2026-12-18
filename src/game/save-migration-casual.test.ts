import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import type { GameState } from '../rules/types';
import { migrateCasualState } from './save-migration-casual';

const content = loadContent();
const rules = createRules(content);

/** A pre-D-032 run: 7-mark glass and two battles plus the boss in each of the first regions. */
function oldRun(battleIndex: number, glass: number): GameState {
  const g = rules.newRun({ seed: 'old', mode: 'standard', date: null });
  const run = g.run!;
  run.glass = glass;
  run.glassMax = 7;
  run.region = 'reedwater';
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
    const boss = content.regions.reedwater!.bossMap;
    // Won the first of three: the boss is next.
    let g = migrateCasualState(content, rules, oldRun(0, 7))!;
    expect(g.run!.regionMaps.reedwater).toEqual(['m1', boss]);
    expect(g.run!.battleIndex).toBe(0);
    // On the second: it becomes the region's one battle, and the boss still follows.
    g = migrateCasualState(content, rules, oldRun(1, 7))!;
    expect(g.run!.regionMaps.reedwater).toEqual(['m2', boss]);
    expect(g.run!.battleIndex).toBe(0);
    // At the boss: still the boss.
    g = migrateCasualState(content, rules, oldRun(2, 7))!;
    expect(g.run!.regionMaps.reedwater).toEqual(['m1', boss]);
    expect(g.run!.battleIndex).toBe(1);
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
