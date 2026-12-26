// refine4 (hint4): the Hint never says End turn over useful damage, keeps its plan for step 2,
// plans only for heroes who can still act, and plays the boss's own rule.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../../content';
import { createRules, GLASS_MAX } from '../../rules';
import type { Action, GameEvent, GameState, Preview } from '../../rules/types';
import { type HintPlan, hintPlan } from './assist';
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

/** A step that hurts a Drowned and costs nothing: no house, no wright, no worse coming turn. */
function freeDamage(s: GameState): boolean {
  const b = s.battle!;
  const side = new Map(b.units.map((u) => [u.id, u.side]));
  const f0 = rules.forecastTurn(s);
  if (f0.events.some((e) => e.type === 'damage' && side.get(e.unit) === 'wright')) return false;
  const clean = (p: Preview) => {
    const ev: readonly GameEvent[] = p.events;
    if (!ev.some((e) => e.type === 'damage' && e.amount > 0 && side.get(e.unit) === 'drowned'))
      return false;
    if (ev.some((e) => e.type === 'houseHit')) return false;
    if (
      ev.some((e) => (e.type === 'damage' || e.type === 'eaten') && side.get(e.unit) === 'wright')
    )
      return false;
    if (p.state.battle?.phase !== 'player') return true;
    const f = rules.forecastTurn(p.state);
    return (
      f.summary.housesHit <= f0.summary.housesHit &&
      !f.events.some((e) => e.type === 'damage' && side.get(e.unit) === 'wright' && e.amount > 0)
    );
  };
  const free = new Set(
    b.units.filter((u) => u.side === 'wright' && !u.acted && !u.frozen).map((u) => u.id),
  );
  const legal = rules.legalActions(s);
  for (const a of legal) {
    if (a.type === 'ability' && free.has(a.unit) && clean(rules.previewAction(s, a))) return true;
    if (a.type !== 'move' || !free.has(a.unit)) continue;
    const pm = rules.previewAction(s, a);
    for (const f of rules.legalActions(pm.state))
      if (f.type === 'ability' && f.unit === a.unit && clean(rules.previewAction(pm.state, f)))
        return true;
  }
  return false;
}

/** Play a battle by the hints alone, checking each one; returns what was seen. */
function playByHints(map: string, seed: string, turns = 4) {
  let s = battle(map, seed);
  const seen = { steps: 0, follows: 0, kept: 0, rules: new Set<string>() };
  let prev: HintPlan | null = null;
  for (let n = 0; n < 60 && s.battle?.phase === 'player' && s.battle.turn <= turns; n++) {
    const plan: HintPlan = hintPlan(rules, s, prev)!;
    if (prev) {
      seen.follows++;
      if (J(plan.action) === J(prev.follow)) {
        seen.kept++;
        expect(plan.part).toBe(2);
      }
    }
    prev = null;
    if (plan.kind !== 'step' || !plan.action) {
      expect(freeDamage(s), `${map}/${seed} t${s.battle.turn}: End turn over free damage`).toBe(
        false,
      );
      const end = rules.legalActions(s).find((a: Action) => a.type === 'endTurn')!;
      s = rules.applyAction(s, end).state;
      continue;
    }
    seen.steps++;
    if (plan.gain?.rule) seen.rules.add(plan.gain.rule);
    const a = plan.action as Extract<Action, { unit: string }>;
    const who = s.battle.units.find((u) => u.id === a.unit)!;
    expect(who.acted || who.frozen, `${map}/${seed}: a step for ${who.id}, who is done`).toBe(
      false,
    );
    expect(rules.legalActions(s).map(J)).toContain(J(a));
    if (a.type === 'move' && plan.follow) prev = plan;
    s = rules.applyAction(s, a).state;
  }
  return seen;
}

describe('hintPlan refine4', () => {
  it('never says End turn over free damage, nor plans for a hero who is done', () => {
    let steps = 0;
    for (const map of ['millrace', 'mill-dam', 'blowhole', 'still-pool', 'the-eye'])
      for (const seed of ['a', 'b']) steps += playByHints(map, seed).steps;
    expect(steps).toBeGreaterThan(20);
  });

  it('keeps its plan: once the hinted move is taken, step 2 is the follow-up it named', () => {
    let follows = 0;
    let kept = 0;
    for (const map of ['millrace', 'the-stair', 'blowhole', 'the-eye'])
      for (const seed of ['a', 'b', 'c']) {
        const seen = playByHints(map, seed, 3);
        follows += seen.follows;
        kept += seen.kept;
      }
    expect(follows).toBeGreaterThan(0);
    expect(kept).toBe(follows);
  });

  it("plays the Choir's own rule: a Bolt through the pool that zaps singers", () => {
    const rules_ = new Set<string>();
    for (const seed of ['a', 'b', 'c', 'd'])
      for (const r of playByHints('still-pool', seed, 2).rules) rules_.add(r);
    expect(rules_.has('choir')).toBe(true);
  });

  it('closes in instead of stalling when nothing is in reach and nothing threatens', () => {
    // A board with the Drowned far off: the hint walks a wright toward them, for free.
    let s = battle('still-pool', 'a');
    const b = s.battle!;
    const far = b.units.filter((u) => u.side === 'drowned');
    s = {
      ...s,
      battle: {
        ...b,
        units: b.units.filter((u) => u.side === 'wright' || u.id === far[0]!.id),
      },
    };
    const plan = hintPlan(rules, s)!;
    if (plan.kind === 'step' && plan.approach) {
      expect(plan.action?.type).toBe('move');
      expect(plan.cost ?? []).toEqual([]);
    } else expect(plan.kind).toBe('step');
  });
});
