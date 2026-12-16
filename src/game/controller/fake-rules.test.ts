import { describe, expect, it } from 'vitest';
import type { BattleState, GameState, RunState } from '../../rules/types';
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
    if (move?.type !== 'move') throw new Error('no move');
    s = rules.applyAction(s, move).state;
    const seq1 = s.battle?.seq;
    s = rules.applyAction(s, { type: 'undoMove', unit: move.unit }).state;
    expect(s.battle?.seq).toBe(seq1);
    s = rules.applyAction(s, { type: 'rewind' }).state;
    expect(s.battle?.seq).toBe(seq0);
    expect(s.battle?.rewindsLeft).toBe(0);
  });
});

describe('the fake run matches the real mending (R-14.2, R-14.3a, D-020/D-022)', () => {
  const rules = createFakeRules();
  const upgradeStage = (glass: number, cores = 1): GameState => {
    const s = rules.newRun({ seed: 'mend', mode: 'standard', date: null });
    const run = s.run as RunState;
    return { ...s, run: { ...run, stage: 'upgrade', glass, cores, regionsDone: ['reedwater'] } };
  };

  it('starts battles from chooseRegion and continue; startBattle is never legal', () => {
    let s = rules.newRun({ seed: 'flow', mode: 'standard', date: null });
    expect(rules.legalActions(s)).toEqual([{ type: 'chooseRegion', region: 'reedwater' }]);
    s = rules.applyAction(s, { type: 'chooseRegion', region: 'reedwater' }).state;
    expect(s.run?.stage).toBe('battle');
    expect(s.battle?.phase).toBe('deploy');
    expect(rules.legalActions(s).some((a) => a.type === 'startBattle')).toBe(false);
    expect(() => rules.applyAction(s, { type: 'startBattle' })).toThrow(RangeError);
  });

  /**
   * A run in battle `index` on its last turn with no Drowned and no marks, the glass at `glass` and
   * `hit` houses already hit, so endTurn wins it.
   */
  const lastTurn = (glass: number, hit: number, index = 0): GameState => {
    let s = rules.newRun({ seed: 'settle', mode: 'standard', date: null });
    s = rules.applyAction(s, { type: 'chooseRegion', region: 'reedwater' }).state;
    s = rules.applyAction(s, { type: 'confirmDeploy' }).state;
    const b = s.battle as BattleState;
    const run = s.run as RunState;
    return {
      ...s,
      run: { ...run, glass, battleIndex: index },
      battle: {
        ...b,
        glass,
        turn: b.turnLimit,
        units: b.units.filter((u) => u.side === 'wright'),
        spawns: [],
        stats: { ...b.stats, housesHit: hit },
      },
    };
  };
  const win = (s: GameState) => rules.applyAction(s, { type: 'endTurn' });

  it('mends +1 on a win, +2 on a clean win, never above the max, and only when it changes', () => {
    const clean = win(lastTurn(4, 0));
    expect(clean.state.battle?.phase).toBe('won');
    expect(clean.state.run).toMatchObject({ glass: 6, stage: 'reward' });
    expect(clean.events).toContainEqual({ type: 'glassRestored', glassBefore: 4, glassAfter: 6 });

    const dirty = win(lastTurn(4, 1));
    expect(dirty.state.run).toMatchObject({ glass: 5, stage: 'reward' });
    expect(dirty.events).toContainEqual({ type: 'glassRestored', glassBefore: 4, glassAfter: 5 });

    const capped = win(lastTurn(6, 0));
    expect(capped.state.run?.glass).toBe(7);
    const full = win(lastTurn(7, 0));
    expect(full.state.run?.glass).toBe(7);
    expect(full.events.some((e) => e.type === 'glassRestored')).toBe(false);
    // The preview tells the same story (the board tells the truth).
    expect(rules.previewAction(lastTurn(4, 0), { type: 'endTurn' }).events).toEqual(clean.events);
  });

  it("drops a core after the region's last battle, then continue opens the core screen", () => {
    const last = win(lastTurn(5, 1, 1));
    expect(last.events).toContainEqual({ type: 'coreGained', cores: 1 });
    expect(last.state.run).toMatchObject({ glass: 6, cores: 1, stage: 'reward' });
    const next = rules.applyAction(last.state, { type: 'continue' });
    expect(next.state.run?.stage).toBe('upgrade');
    expect(next.state.battle).toBeNull();
    // After the first battle, continue starts the next battle directly.
    const first = rules.applyAction(win(lastTurn(5, 0)).state, { type: 'continue' });
    expect(first.state.run).toMatchObject({ stage: 'battle', battleIndex: 1 });
    expect(first.state.battle?.phase).toBe('deploy');
  });

  it('offers the open upgrades, then mendGlass below the max, then skip', () => {
    const legal = rules.legalActions(upgradeStage(4));
    expect(legal.at(-2)).toEqual({ type: 'mendGlass' });
    expect(legal.at(-1)).toEqual({ type: 'skipUpgrade' });
    expect(legal.filter((a) => a.type === 'pickUpgrade')).toHaveLength(6);
    expect(rules.legalActions(upgradeStage(7))).not.toContainEqual({ type: 'mendGlass' });
  });

  it('mendGlass spends a core on +2, capped at the max', () => {
    const r = rules.applyAction(upgradeStage(3), { type: 'mendGlass' });
    expect(r.state.run?.glass).toBe(5);
    expect(r.state.run?.cores).toBe(0);
    expect(r.state.run?.stage).toBe('won');
    expect(r.events).toEqual([{ type: 'glassRestored', glassBefore: 3, glassAfter: 5 }]);
    const capped = rules.applyAction(upgradeStage(6, 2), { type: 'mendGlass' });
    expect(capped.state.run?.glass).toBe(7);
    // A core is left and there are upgrades to buy: the core screen stays open.
    expect(capped.state.run?.stage).toBe('upgrade');
    expect(() => rules.applyAction(upgradeStage(7), { type: 'mendGlass' })).toThrow(RangeError);
  });
});
