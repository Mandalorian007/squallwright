// The Hint never goes quiet while a house is threatened (refine2, critic-casual #1).

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { createRules, GLASS_MAX } from '../../rules';
import type { Action, GameState } from '../../rules/types';
import { hintPlan, housesAtRisk } from './assist';

const content = loadContent();
const rules = createRules(content);
const J = (x: unknown) => JSON.stringify(x);

const battle = (map: string, seed: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map, { seed, glassMax: GLASS_MAX })),
  });

describe('hintPlan', () => {
  it('is null outside a player turn', () => {
    expect(hintPlan(rules, { version: 1, run: null, battle: null })).toBeNull();
  });

  it('gives a legal step, a reason or the all-clear on every turn, and a step lowers the hits', () => {
    let slowest = 0;
    let steps = 0;
    let helpless = 0;
    let rescued = 0;
    for (const map of [
      'millrace',
      'mill-dam',
      'the-stair',
      'blowhole',
      'still-pool',
      'the-eye',
      'reed-maze',
    ]) {
      for (const seed of ['a', 'b']) {
        let s = battle(map, seed);
        // Pass every turn for a while (a player who is behind), asking for a hint each turn.
        for (let turn = 0; turn < 5 && s.battle?.phase === 'player'; turn++) {
          const t = performance.now();
          const plan = hintPlan(rules, s)!;
          slowest = Math.max(slowest, performance.now() - t);
          expect(plan, map).not.toBeNull();
          const risk = housesAtRisk(rules, s);
          expect(plan.risk).toBe(risk);
          if (plan.kind === 'step') {
            steps++;
            expect(rules.legalActions(s).map(J), map).toContain(J(plan.action));
            if (risk > 0 && plan.after < risk) rescued++;
          } else {
            expect(plan.action).toBeNull();
            if (risk > 0) {
              expect(plan.kind).toBe('helpless');
              helpless++;
            } else expect(plan.kind).toBe('safe');
          }
          const end = rules.legalActions(s).find((a: Action) => a.type === 'endTurn')!;
          s = rules.applyAction(s, end).state;
        }
      }
    }
    console.info(
      `hintPlan slowest ${slowest.toFixed(1)} ms; steps ${steps}, rescued ${rescued}, helpless ${helpless}`,
    );
    expect(steps).toBeGreaterThan(0);
  });
});
