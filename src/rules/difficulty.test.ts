// difficulty20 (R-14.7): the level table and how a run and its battles apply it.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { DIFFICULTY_LEVELS } from '../content/types';
import {
  battleDifficulty,
  DEFAULT_DIFFICULTY,
  DIFFICULTY,
  DIFFICULTY_IDS,
  type DifficultyDef,
  difficultyApplies,
  nextBattleTakesLevel,
  runDifficulty,
  withDifficulty,
} from './difficulty';
import { createRules } from './index';
import { marksThisTurn } from './state';
import type { BattleState, DifficultyId, GameState } from './types';

const content = loadContent();
const rules = createRules(content);

function battleOf(mapId: string, difficulty?: DifficultyId): BattleState {
  const setup = setupForMap(content, mapId, { seed: `difficulty/${mapId}` });
  return rules.newBattle({ ...setup, ...(difficulty ? { difficulty } : {}) });
}

/** A standard run at `difficulty`, into its first battle in `region`. */
function runBattle(difficulty: DifficultyId | undefined, region = 'gale-cliffs'): GameState {
  const run = rules.newRun({
    seed: 'difficulty-run',
    mode: 'standard',
    date: null,
    ...(difficulty ? { difficulty } : {}),
  });
  return rules.applyAction(run, { type: 'chooseRegion', region }).state;
}

/** Every Drowned max HP seen over `turns` end-turns. */
function maxHps(s0: GameState, turns: number): Map<string, number> {
  let s = rules.autoDeploy(s0);
  const seen = new Map<string, number>();
  for (let i = 0; i < turns && s.battle?.phase === 'player'; i++) {
    for (const u of s.battle.units) if (u.side === 'drowned') seen.set(u.id, u.maxHp);
    s = rules.applyAction(s, { type: 'endTurn' }).state;
  }
  return seen;
}

describe('the difficulty table', () => {
  it('has three levels, gentlest first, Squall the default', () => {
    expect(DIFFICULTY_IDS).toEqual(['calm', 'squall', 'tempest']);
    expect(Object.keys(DIFFICULTY).sort()).toEqual([...DIFFICULTY_IDS].sort());
    expect(DEFAULT_DIFFICULTY).toBe('squall');
    // The content validator's copy of the ids (content may not import rule values).
    expect(DIFFICULTY_LEVELS).toEqual(DIFFICULTY_IDS);
  });

  it('Squall is the game as tuned: no change at all', () => {
    expect(DIFFICULTY.squall).toEqual({ easyWaves: false, drownedHp: 0, waveBonus: 0 });
  });

  it('Calm is gentler and Tempest harder, on every knob', () => {
    const { calm, squall, tempest } = DIFFICULTY;
    expect(calm.easyWaves).toBe(true);
    expect(tempest.easyWaves).toBe(false);
    expect(calm.drownedHp).toBeLessThanOrEqual(squall.drownedHp);
    expect(calm.waveBonus).toBeLessThanOrEqual(squall.waveBonus);
    expect(tempest.drownedHp + tempest.waveBonus).toBeGreaterThan(0);
    for (const d of DIFFICULTY_IDS) {
      expect(Number.isInteger(DIFFICULTY[d].drownedHp)).toBe(true);
      expect(Number.isInteger(DIFFICULTY[d].waveBonus)).toBe(true);
      expect(DIFFICULTY[d].drownedHp).toBeGreaterThanOrEqual(0);
      expect(DIFFICULTY[d].waveBonus).toBeGreaterThanOrEqual(0);
    }
  });

  it('reads a missing or unknown level as Squall', () => {
    expect(runDifficulty(null)).toBe('squall');
    expect(runDifficulty({})).toBe('squall');
    expect(runDifficulty({ difficulty: 'hard' as DifficultyId })).toBe('squall');
    expect(battleDifficulty({})).toBe(DIFFICULTY.squall);
    expect(battleDifficulty({ difficulty: 'tempest' })).toBe(DIFFICULTY.tempest);
  });
});

describe('a run at a level', () => {
  it('newRun keeps the level; Squall stays absent, so old and new saves match', () => {
    expect(rules.newRun({ seed: 's', mode: 'standard', date: null }).run!.difficulty).toBe(
      undefined,
    );
    const squall = rules.newRun({ seed: 's', mode: 'standard', date: null, difficulty: 'squall' });
    expect(squall).toEqual(rules.newRun({ seed: 's', mode: 'standard', date: null }));
    expect(
      rules.newRun({ seed: 's', mode: 'standard', date: null, difficulty: 'calm' }).run!.difficulty,
    ).toBe('calm');
  });

  it('the Daily is one squall for everyone: it never takes a level', () => {
    const d = rules.newRun({ seed: 'd', mode: 'daily', date: '2026-12-26', difficulty: 'tempest' });
    expect(d.run!.difficulty).toBe(undefined);
    expect(withDifficulty(d, 'calm')).toBe(d);
    expect(difficultyApplies({ ...d.run!, difficulty: 'tempest' })).toBe(false);
  });

  it('polish31: the next battle takes the level only once the party will be whole', () => {
    const r = rules.newRun({ seed: 'p', mode: 'standard', date: null, difficulty: 'tempest' }).run!;
    // The tutorial run: Wren alone, then Wren and Osric; Hesper joins for battle 3.
    expect(nextBattleTakesLevel({ ...r, party: ['wren'] })).toBe(false);
    expect(nextBattleTakesLevel({ ...r, party: ['wren', 'osric'] })).toBe(true);
    expect(nextBattleTakesLevel({ ...r, party: ['wren', 'osric', 'hesper'] })).toBe(true);
    const { party: _p, ...whole } = r;
    expect(nextBattleTakesLevel(whole)).toBe(true);
    expect(nextBattleTakesLevel({ ...r, mode: 'daily' })).toBe(false);
  });

  it('a Squall run battle is exactly the one before difficulty20', () => {
    const a = runBattle(undefined);
    const b = runBattle('squall');
    expect(b).toEqual(a);
    expect(a.battle!.difficulty).toBe(undefined);
    expect(a.battle!.easy).toBe(undefined);
  });

  it('a Calm run battle starts on Easy: every wave halved', () => {
    const b = runBattle('calm').battle!;
    expect(b.difficulty).toBe('calm');
    expect(b.easy).toBe(true);
    const squall = runBattle(undefined).battle!;
    for (let t = 1; t < squall.turnLimit; t++)
      expect(marksThisTurn({ ...b, turn: t })).toBe(
        Math.floor(marksThisTurn({ ...squall, turn: t }) / 2),
      );
  });

  it('a Tempest run battle follows its row: marks on every wave turn, Drowned HP', () => {
    const { waveBonus, drownedHp } = DIFFICULTY.tempest;
    const t = runBattle('tempest');
    const s = runBattle(undefined);
    expect(t.battle!.difficulty).toBe('tempest');
    for (let turn = 1; turn < s.battle!.turnLimit; turn++) {
      const k = marksThisTurn({ ...s.battle!, turn });
      expect(marksThisTurn({ ...t.battle!, turn })).toBe(k > 0 ? k + waveBonus : 0);
    }
    const hpT = [...maxHps(t, 3).values()];
    const hpS = [...maxHps(s, 3).values()];
    expect(hpT.length).toBeGreaterThan(0);
    expect(Math.min(...hpT)).toBe(Math.min(...hpS) + drownedHp);
  });

  it('the drownedHp knob adds to regular Drowned when a row sets it', () => {
    const row = DIFFICULTY.tempest as DifficultyDef;
    const was = row.drownedHp;
    try {
      row.drownedHp = was + 2;
      const hpT = [...maxHps(runBattle('tempest'), 3).values()];
      const hpS = [...maxHps(runBattle(undefined), 3).values()];
      expect(Math.min(...hpT)).toBe(Math.min(...hpS) + was + 2);
    } finally {
      row.drownedHp = was;
    }
  });

  it('bosses never change', () => {
    for (const d of DIFFICULTY_IDS) {
      const b = battleOf('blowhole', d);
      const boss = b.units.find((u) => u.side === 'drowned' && content.units[u.def]?.boss);
      expect(boss?.maxHp).toBe(content.units[boss!.def]!.hp);
    }
  });

  it('the level survives every action and undo snapshot', () => {
    let s = rules.autoDeploy(runBattle('tempest'));
    s = rules.applyAction(s, { type: 'endTurn' }).state;
    expect(s.battle!.difficulty).toBe('tempest');
    expect(s.battle!.turnStart).toBeTruthy();
  });

  it("the tutorial run's first lessons play as Squall while the party is short", () => {
    const run = rules.newRun({ seed: 'tut', mode: 'standard', date: null, difficulty: 'tempest' });
    const r = { ...run.run!, party: ['wren' as const] };
    expect(difficultyApplies(r)).toBe(false);
    const s = rules.applyAction({ ...run, run: r }, { type: 'chooseRegion', region: 'reedwater' });
    expect(s.state.battle!.difficulty).toBe(undefined);
    expect(difficultyApplies({ ...r, party: ['wren', 'osric', 'hesper'] })).toBe(true);
  });
});

describe('changing the level mid-run', () => {
  it('withDifficulty sets the run and leaves the battle under way alone', () => {
    const g = runBattle('calm');
    const h = withDifficulty(g, 'tempest');
    expect(h).not.toBe(g);
    expect(h.run!.difficulty).toBe('tempest');
    expect(h.battle).toBe(g.battle);
    expect(g.run!.difficulty).toBe('calm');
    expect(withDifficulty(h, 'tempest')).toBe(h);
  });

  it('applies from the next battle', () => {
    // A Squall run between battles turns Calm: the battle it starts next is on Easy.
    const run = rules.newRun({ seed: 'mid', mode: 'standard', date: null });
    const calm = withDifficulty(run, 'calm');
    const next = rules.applyAction(calm, { type: 'chooseRegion', region: 'gale-cliffs' }).state;
    expect(next.battle!.easy).toBe(true);
    expect(next.battle!.difficulty).toBe('calm');
  });
});
