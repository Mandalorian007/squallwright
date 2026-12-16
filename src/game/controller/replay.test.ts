import { describe, expect, it } from 'vitest';
import { createRng } from '../../rules/rng';
import { createController } from './controller';
import { createFakeRules, fakeBattleState, fakeSetup } from './fake-rules';
import { battleState, replay } from './replay';
import { soak } from './testing';

describe('replay', () => {
  const rules = createFakeRules();

  it('rebuilds a controller battle from (BattleSetup, actions)', () => {
    const setup = fakeSetup('rp');
    const r = soak(rules, battleState(rules, setup), createRng('rp-bot'));
    const again = replay(rules, setup, r.actions);
    expect(again.state).toEqual(r.final);
    expect(again.steps.map((s) => s.action)).toEqual(r.actions);
    expect(again.events).toEqual(again.steps.flatMap((s) => s.events));
  });

  it('matches the controller history event for event', () => {
    const initial = fakeBattleState(rules, 'hist');
    const ctl = createController(rules, { initial });
    ctl.dispatch({ type: 'confirmDeploy' });
    const move = ctl.legal().find((a) => a.type === 'move');
    if (move) ctl.dispatch(move);
    ctl.dispatch({ type: 'endTurn' });
    const r = replay(
      rules,
      initial,
      ctl.history.map((h) => h.action),
    );
    expect(r.steps).toEqual(ctl.history);
    expect(r.state).toEqual(ctl.state);
  });

  it('is deterministic: the same setup and actions give the same result', () => {
    const setup = fakeSetup('det');
    const { actions } = soak(rules, battleState(rules, setup), createRng('det-bot'));
    expect(JSON.stringify(replay(rules, setup, actions))).toBe(
      JSON.stringify(replay(rules, setup, actions)),
    );
  });

  it('names the step of an illegal action', () => {
    expect(() =>
      replay(rules, fakeSetup('bad'), [{ type: 'confirmDeploy' }, { type: 'confirmDeploy' }]),
    ).toThrow(/replay step 1/);
  });
});
