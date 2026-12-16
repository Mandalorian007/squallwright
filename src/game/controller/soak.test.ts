import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { createRng } from '../../rules/rng';
import { createFakeRules, fakeBattleState } from './fake-rules';
import { replay } from './replay';
import { createRunSave, resume } from './save';
import { countingRules, soak } from './testing';

describe('soak: 200 seeded bot battles through the controller (fake rules)', () => {
  it('never throws, always ends, and the cache never serves a stale preview', () => {
    const rules = createFakeRules();
    const outcomes = { won: 0, lost: 0 };
    let previews = 0;
    let truths = 0;
    let steps = 0;
    let rewinds = 0;
    let undos = 0;
    for (let i = 0; i < 200; i++) {
      const initial = fakeBattleState(rules, `soak/${i}`);
      const storage = new MemoryStorage();
      const save = createRunSave({ storage, debounceMs: 0, autoFlush: false });
      const r = soak(rules, initial, createRng(`bot/${i}`), { save });
      expect(r.outcome, `battle ${i}`).not.toBeNull();
      outcomes[r.outcome as 'won' | 'lost']++;
      previews += r.previewsChecked;
      truths += r.truthsChecked;
      steps += r.steps;
      rewinds += r.actions.filter((a) => a.type === 'rewind').length;
      undos += r.actions.filter((a) => a.type === 'undoMove').length;
      // The battle replays exactly from (setup, actions), and the save holds the final state.
      expect(JSON.stringify(replay(rules, initial, r.actions).state)).toBe(JSON.stringify(r.final));
      expect(JSON.stringify(resume(save))).toBe(JSON.stringify(r.final));
    }
    expect(outcomes.won + outcomes.lost).toBe(200);
    expect(outcomes.won).toBeGreaterThan(0);
    expect(previews).toBeGreaterThan(1000);
    expect(truths).toBeGreaterThan(500);
    // The bot exercised the rule-action undo paths too.
    expect(rewinds).toBeGreaterThan(5);
    expect(undos).toBeGreaterThan(5);
    expect(steps).toBeGreaterThan(200 * 10);
  }, 120_000);

  it('plays whole fake runs (run actions included) without touching a frozen state', () => {
    const rules = countingRules(createFakeRules());
    for (let i = 0; i < 10; i++) {
      const initial = rules.newRun({ seed: `run/${i}`, mode: 'standard', date: null });
      const r = soak(rules, initial, createRng(`runbot/${i}`), {}, (s) => {
        const stage = s.run?.stage;
        return stage === 'won' || stage === 'lost';
      });
      expect(['won', 'lost']).toContain(r.final.run?.stage);
      expect(replay(rules, initial, r.actions).state).toEqual(r.final);
    }
  });
});
