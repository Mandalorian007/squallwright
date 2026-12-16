import { describe, expect, it } from 'vitest';
import { createFakeRules, fakeBattleState } from './fake-rules';
import { deepFreeze } from './testing';

describe('the fake RulesApi keeps the contract the controller relies on', () => {
  const rules = createFakeRules();

  it('throws a RangeError naming an illegal action', () => {
    const s = fakeBattleState(rules, 'f');
    expect(() => rules.applyAction(s, { type: 'endTurn' })).toThrow(/illegal action.*endTurn/);
  });

  it('is pure: frozen input, preview equals apply, and the legal list is canonical', () => {
    const s = deepFreeze(fakeBattleState(rules, 'f'));
    const started = deepFreeze(rules.applyAction(s, { type: 'confirmDeploy' }).state);
    const legal = rules.legalActions(started);
    expect(legal.at(-1)).toEqual({ type: 'endTurn' });
    for (const a of legal) {
      const p = rules.previewAction(started, a);
      expect(p.state).toEqual(rules.applyAction(started, a).state);
    }
  });

  it('forecasts the turn through the surface step, never the next telegraph', () => {
    const s = rules.applyAction(fakeBattleState(rules, 'f'), { type: 'confirmDeploy' }).state;
    const f = rules.forecastTurn(s);
    const steps = f.events.flatMap((e) => (e.type === 'step' ? [e.step] : []));
    expect(steps).toContain('drowned');
    expect(steps).not.toContain('roundEnd');
    expect(steps).not.toContain('telegraph');
  });

  it('keeps seq on undoMove and takes it back on rewind', () => {
    let s = rules.applyAction(fakeBattleState(rules, 'f'), { type: 'confirmDeploy' }).state;
    const seq0 = s.battle?.seq;
    const move = rules.legalActions(s).find((a) => a.type === 'move');
    if (!move || move.type !== 'move') throw new Error('no move');
    s = rules.applyAction(s, move).state;
    const seq1 = s.battle?.seq;
    s = rules.applyAction(s, { type: 'undoMove', unit: move.unit }).state;
    expect(s.battle?.seq).toBe(seq1);
    s = rules.applyAction(s, { type: 'rewind' }).state;
    expect(s.battle?.seq).toBe(seq0);
    expect(s.battle?.rewindsLeft).toBe(0);
  });
});
