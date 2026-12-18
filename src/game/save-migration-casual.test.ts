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
