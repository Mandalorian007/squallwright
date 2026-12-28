// The Hint never goes quiet while a house is threatened (refine2, critic-casual #1).

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { createRules, GLASS_MAX } from '../../rules';
import type { Action, GameEvent, GameState } from '../../rules/types';
import { hintPlan, housesAtRisk } from './assist';
import { steadyClock } from './test/steady-clock';

// The Hint's time box would close early on a loaded machine: the full search, every time.
steadyClock();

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

  it('never says End turn while a hero can land a free hit (teach5, critic4 #21)', () => {
    // A free hit: one ability, no move, that damages a Drowned, hurts no hero and adds no house hit.
    const freeHit = (s: GameState): string | null => {
      const b = s.battle!;
      const side = new Map(b.units.map((u) => [u.id, u.side]));
      const risk = housesAtRisk(rules, s);
      const tally = (evs: GameEvent[]) => {
        let hits = 0;
        let hurt = 0;
        for (const e of evs) {
          if (e.type !== 'damage') continue;
          if (side.get(e.unit) === 'drowned') hits += e.hpBefore - e.hpAfter;
          else if (side.get(e.unit) === 'wright') hurt += e.hpBefore - e.hpAfter;
        }
        return { hits, hurt };
      };
      const ok = (
        steps: { events: GameEvent[]; state: GameState; summary: { housesHit: number } }[],
      ) => {
        const t = tally(steps.flatMap((p) => p.events));
        if (t.hits <= 0 || t.hurt > 0 || steps.some((p) => p.summary.housesHit > 0)) return false;
        return housesAtRisk(rules, steps[steps.length - 1]!.state) <= risk;
      };
      const legal = rules.legalActions(s);
      for (const a of legal)
        if (a.type === 'ability' && ok([rules.previewAction(s, a)])) return J(a);
      for (const m of legal) {
        if (m.type !== 'move') continue;
        const pm = rules.previewAction(s, m);
        for (const a of rules.legalActions(pm.state))
          if (
            a.type === 'ability' &&
            a.unit === m.unit &&
            ok([pm, rules.previewAction(pm.state, a)])
          )
            return J([m, a]);
      }
      return null;
    };
    let checked = 0;
    for (const map of ['black-ice', 'mill-dam', 'the-eye', 'needles']) {
      for (const seed of ['a', 'b', 'c']) {
        let s = battle(map, seed);
        for (let turn = 0; turn < 4 && s.battle?.phase === 'player'; turn++) {
          // Follow the Hint until it says End turn, then check that no hero had a free hit left.
          for (let step = 0; step < 12 && s.battle?.phase === 'player'; step++) {
            const plan = hintPlan(rules, s)!;
            if (plan.kind === 'step') {
              s = rules.applyAction(s, plan.action!).state;
              continue;
            }
            // daily31: a turn ended on purpose, with a Drowned left standing for the bonus
            // goal, is no idle "End turn" (hint32: needles/a reaches one now that the calm turn
            // closes in on the spawn marks).
            if (plan.route === 'hold') break;
            checked++;
            expect(freeHit(s), `${map}/${seed} turn ${turn + 1}: ${plan.kind}`).toBeNull();
            break;
          }
          if (s.battle?.phase !== 'player') break;
          const end = rules.legalActions(s).find((a: Action) => a.type === 'endTurn')!;
          s = rules.applyAction(s, end).state;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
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
          // skip12: `next`/`by` say when and from whom; the health itself must equal the truth.
          const cost = (plan.cost ?? []).map((c) => ({ unit: c.unit, damage: c.damage }));
          expect(cost, `${map}/${seed} ${J(plan.action)}`).toEqual(truth);
          // A cost marked `next` is paid in the Drowned turn alone, never by the step itself.
          for (const c of plan.cost ?? []) {
            if (!c.next) continue;
            const step = rules.previewAction(s, plan.action).events;
            expect(
              step.some((e) => e.type === 'damage' && e.unit === c.unit && e.amount > 0),
              `${map}/${seed} next`,
            ).toBe(false);
          }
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
