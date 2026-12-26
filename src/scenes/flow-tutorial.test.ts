import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import type { GameState } from '../rules/types';
import { battleOneStart, isRunBattleOne, TUTORIAL_MAP, tutorialRunBattle } from './flow';

const content = loadContent();
const rules = createRules(content);
const seeds = Array.from({ length: 24 }, (_, i) => `onboard-${i}`);
const deployed = (s: GameState) => rules.applyAction(s, { type: 'confirmDeploy' }).state;

describe('the first-timer run (D-030a)', () => {
  it('opens on Millrace in the Reedwater, every seed', () => {
    for (const seed of seeds) {
      const s = tutorialRunBattle(rules, seed);
      expect(s.battle?.mapId).toBe(TUTORIAL_MAP);
      expect(s.run?.region).toBe('reedwater');
      expect(s.run?.regionMaps.reedwater?.[0]).toBe(TUTORIAL_MAP);
      // Only the order changes: still three distinct Reedwater maps.
      expect(new Set(s.run?.regionMaps.reedwater).size).toBe(s.run?.regionMaps.reedwater?.length);
      expect(isRunBattleOne(s)).toBe(true);
    }
  });

  it('threatens at most one house on turn 1, every seed', () => {
    for (const seed of seeds) {
      const s = deployed(tutorialRunBattle(rules, seed));
      expect(rules.forecastTurn(s).summary.housesHit, seed).toBeLessThanOrEqual(1);
    }
  });
});

describe("a run's first battle, from its start (D-030a)", () => {
  it('is the same state the battle opened in, whatever happened since', () => {
    const start = tutorialRunBattle(rules, 'onboard-x');
    let s = deployed(start);
    for (let i = 0; i < 20 && s.battle?.phase === 'player'; i++)
      s = rules.applyAction(s, { type: 'endTurn' }).state;
    // roster16: Wren's two beetles can't empty a full glass, so idling ends the battle (won by
    // holding on); "Try this battle again" still rebuilds the start, party and all.
    expect(s.battle?.phase).not.toBe('player');
    expect(start.run?.party).toEqual(['wren']);
    const again = battleOneStart(rules, s);
    expect(again).toEqual(start);
    expect(again?.run?.glass).toBe(again?.run?.glassMax);
    expect(again?.battle?.phase).toBe('deploy');
  });

  it('is null for any battle but a standard run battle 1', () => {
    const start = tutorialRunBattle(rules, 'onboard-y');
    const second = structuredClone(start);
    second.run!.battleIndex = 1;
    expect(isRunBattleOne(second)).toBe(false);
    expect(battleOneStart(rules, second)).toBeNull();
    expect(battleOneStart(rules, { ...start, battle: null })).toBeNull();
    const daily = rules.newRun({ seed: 'd', mode: 'daily', date: '2026-12-16' });
    expect(isRunBattleOne(daily)).toBe(false);
  });
});
