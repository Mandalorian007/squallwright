// Polish wave 5 code review (docs/research/codereview-polish5.md): proving tests.
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import type { GameState } from '../rules/types';
import { dailyResult, starsOfResult } from './daily/record';
import { migrateCasualState } from './save-migration-casual';

const content = loadContent();
const rules = createRules(content);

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

describe('codereview polish5: casual save migration', () => {
  // P2: migrateCasualState lifts battle.glass/glassMax but not battle.turnStart, so Restart turn
  // (or any Undo, which replays from turnStart) puts the hearts back to the old 4 of 7.
  it.fails('Restart turn after migrating a mid-battle save keeps the migrated hearts', () => {
    const g = migrateCasualState(content, rules, oldMidBattle())!;
    expect(g.battle!.glass).toBe(7);
    expect(g.battle!.glassMax).toBe(10);
    const move = rules.legalActions(g).find((a) => a.type === 'move')!;
    let s = rules.applyAction(g, move).state;
    s = rules.applyAction(s, { type: 'rewind' }).state;
    expect(s.battle!.glassMax).toBe(10);
    expect(s.battle!.glass).toBe(7);
  });

  it.fails('Undo after migrating a mid-battle save keeps the migrated hearts', () => {
    const g = migrateCasualState(content, rules, oldMidBattle())!;
    const move = rules.legalActions(g).find((a) => a.type === 'move')!;
    const s = rules.undoAction(rules.applyAction(g, move).state);
    expect(s.battle!.glass).toBe(7);
  });
});

describe('codereview polish5: daily stars', () => {
  // P2: a fresh result's stars count house HITS (stats.housesHit); the fallback for a record
  // saved before stars counts DAMAGED HOUSES (houses - housesSaved). One house hit twice is
  // 1 star when played, 2 stars when re-read from an older record, so isBetter can rank it
  // differently. Proven on the same battle by dropping the stored field.
  it.fails('a record without `stars` reads the same stars it would have been given', () => {
    let g = rules.newRun({ seed: 'daily-stars', mode: 'standard', date: null });
    g = rules.applyAction(g, { type: 'chooseRegion', region: 'reedwater' }).state;
    const b = structuredClone(g.battle!);
    const house = b.tiles.find((t) => t.kind === 'house')!;
    house.hits = 2; // the same house, hit twice
    b.stats.housesHit = 2;
    b.result = { outcome: 'won', reason: 'shoreCleared' } as never;
    const r = dailyResult({ date: '2026-12-18', mapId: b.mapId }, b);
    const { stars: _drop, ...legacy } = r;
    expect(starsOfResult(legacy)).toBe(starsOfResult(r));
  });
});
