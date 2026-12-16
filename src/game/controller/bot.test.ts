import { describe, expect, it } from 'vitest';
import { createRng } from '../../rules/rng';
import type { Action, BattleState, GameState, Preview } from '../../rules/types';
import { chooseBotAction, scoreAction, scorePreview, threatOf } from './bot';
import { createController } from './controller';
import { createFakeRules, fakeBattleState } from './fake-rules';
import { soak } from './testing';

const rules = createFakeRules();

describe('chooseBotAction', () => {
  it('is seeded: the same seed plays the same battle, another seed another', () => {
    const play = (seed: string) =>
      soak(rules, fakeBattleState(rules, 'bot-map'), createRng(seed), { sample: 0 }).actions;
    expect(play('a')).toEqual(play('a'));
    expect(play('a')).not.toEqual(play('b'));
  });

  it('returns null when nothing is legal', () => {
    const done: GameState = { version: 1, run: null, battle: null };
    expect(chooseBotAction(rules, done, createRng(1))).toBeNull();
  });

  it('confirms the deploy, and ends the turn when nothing is worth doing', () => {
    const ctl = createController(rules, { initial: fakeBattleState(rules, 'b1') });
    expect(chooseBotAction(rules, ctl.state, createRng(1))).toEqual({ type: 'confirmDeploy' });
    ctl.dispatch({ type: 'confirmDeploy' });
    let guard = 0;
    let a: Action | null;
    const rng = createRng('t');
    do {
      a = chooseBotAction(rules, ctl.state, rng, { undoChance: 0, rewindChance: 0 });
      if (a) ctl.dispatch(a);
    } while (a && a.type !== 'endTurn' && ++guard < 50);
    expect(a?.type).toBe('endTurn');
  });

  it('prefers kills and never takes an ability that leaves the wrights worse off', () => {
    let killsOffered = 0;
    let killsTaken = 0;
    let abilities = 0;
    let costlyButWorth = 0;
    for (let i = 0; i < 25; i++) {
      const ctl = createController(rules, { initial: fakeBattleState(rules, `pref/${i}`) });
      const rng = createRng(`pref-bot/${i}`);
      for (let step = 0; step < 400; step++) {
        const s = ctl.state;
        const b = s.battle;
        if (!b || b.phase === 'won' || b.phase === 'lost') break;
        const a = chooseBotAction(rules, s, rng, { undoChance: 0, rewindChance: 0 });
        if (!a) break;
        if (b.phase === 'player') {
          const scored = ctl
            .legal()
            .filter((x) => x.type === 'ability')
            .map((x) => ({ x, ...scoreAction(rules, s, x) }));
          const kills = scored.filter((k) => k.preview.summary.kills > 0 && k.score > 0);
          if (kills.length) {
            killsOffered++;
            // A worthwhile kill is on the table: the bot casts, and nothing worse than it.
            expect(a.type).toBe('ability');
            const chosen = scoreAction(rules, s, a).score;
            expect(chosen).toBeGreaterThanOrEqual(Math.max(...kills.map((k) => k.score)) - 0.02);
            if (ctl.preview(a).summary.kills > 0) killsTaken++;
          }
          if (a.type === 'ability') {
            abilities++;
            const { score, preview } = scoreAction(rules, s, a);
            expect(score).toBeGreaterThan(0);
            if (preview.summary.housesHit > 0 || preview.summary.wrightDamage > 0) costlyButWorth++;
          }
        }
        ctl.dispatch(a);
      }
    }
    expect(abilities).toBeGreaterThan(50);
    expect(killsOffered).toBeGreaterThan(5);
    expect(killsTaken / killsOffered).toBeGreaterThan(0.5);
    expect(costlyButWorth).toBeLessThan(abilities / 4);
  });

  it('scores a house hit and a wright hurt below nothing', () => {
    const ctl = createController(rules, { initial: fakeBattleState(rules, 'score') });
    ctl.dispatch({ type: 'confirmDeploy' });
    const s = ctl.state;
    const b = s.battle as BattleState;
    const p = ctl.preview({ type: 'endTurn' });
    const fake = (summary: Preview['summary']): Preview => ({ ...p, summary, events: [] });
    const zero = { housesHit: 0, kills: 0, wrightDamage: 0, wrightsDown: 0 };
    expect(scorePreview(b, fake({ ...zero, housesHit: 1 }))).toBeLessThan(0);
    expect(scorePreview(b, fake({ ...zero, wrightDamage: 1 }))).toBeLessThan(0);
    expect(scorePreview(b, fake({ ...zero, kills: 1 }))).toBeGreaterThan(0);
    expect(threatOf(rules, s)).toBeGreaterThanOrEqual(0);
  });
});
