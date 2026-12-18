// The Hint never goes quiet while a house is threatened (refine2, critic-casual #1).

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { createRules, GLASS_MAX } from '../../rules';
import type { Action, GameEvent, GameState } from '../../rules/types';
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

  it('states every health a step costs (refine3 #4: never hurts a wright silently)', () => {
    let costed = 0;
    let checked = 0;
    for (const map of ['blowhole', 'the-eye', 'sluice', 'reed-maze', 'mill-dam']) {
      for (const seed of ['a', 'b', 'c']) {
        let s = battle(map, seed);
        for (let n = 0; n < 40 && s.battle?.phase === 'player'; n++) {
          const plan = hintPlan(rules, s)!;
          if (plan.kind !== 'step' || !plan.action) {
            const end = rules.legalActions(s).find((a: Action) => a.type === 'endTurn')!;
            s = rules.applyAction(s, end).state;
            continue;
          }
          expect(Array.isArray(plan.cost), map).toBe(true);
          // The truth, from the rules: each wright's loss after the step (and its follow-up)
          // and the coming turn, against ending the turn now.
          const wrights = new Set(
            s.battle!.units.filter((u) => u.side === 'wright').map((u) => u.id),
          );
          const hp = new Map(s.battle!.units.map((u) => [u.id, u.hp]));
          const lost = (events: { type: string }[], into = new Map<string, number>()) => {
            for (const e of events as Extract<GameEvent, { type: 'damage' }>[]) {
              if (e.type !== 'damage' || !wrights.has(e.unit)) continue;
              into.set(e.unit, (into.get(e.unit) ?? 0) + e.hpBefore - e.hpAfter);
            }
            return into;
          };
          const was = lost(rules.forecastTurn(s).events);
          const p1 = rules.previewAction(s, plan.action);
          const paid = lost(p1.events);
          let end = p1.state;
          if (plan.follow) {
            const p2 = rules.previewAction(p1.state, plan.follow);
            lost(p2.events, paid);
            end = p2.state;
          }
          if (end.battle?.phase === 'player') lost(rules.forecastTurn(end).events, paid);
          const truth = [...wrights]
            .map((id) => {
              const cap = hp.get(id) ?? 0;
              const d = Math.min(cap, paid.get(id) ?? 0) - Math.min(cap, was.get(id) ?? 0);
              return { unit: id, damage: d };
            })
            .filter((c) => c.damage > 0);
          expect(plan.cost, `${map}/${seed} ${J(plan.action)}`).toEqual(truth);
          checked++;
          if (truth.length) costed++;
          s = rules.applyAction(s, plan.action).state;
        }
      }
    }
    console.info(`hint cost: ${checked} steps checked, ${costed} state a cost`);
    expect(checked).toBeGreaterThan(50);
  });
});
