import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
import { createRng } from '../../rules/rng';
import { depth } from '../../rules/test/depth';
import { replay } from './replay';
import { createRunSave, resume } from './save';
import { realRules, seededBattle } from './test/fixtures';
import { countingRules, soak } from './testing';

// 40 battles by default; DEEP=1 (pnpm test:deep, run by the full gate) plays 200: about 40 s
// alone, over 5 min with three suites at load 40, hence its 10 min budget.
const BATTLES = depth(40, 200);

describe(`soak: ${BATTLES} seeded bot battles through the controller (real rules)`, () => {
  it('never throws, always ends, and the cache never serves a stale preview', () => {
    const rules = realRules();
    // Every regular battle map in turn, seeded per battle.
    const maps = Object.values(loadContent().maps)
      .filter((m) => !m.dev && m.kind === 'battle')
      .map((m) => m.id);
    const outcomes = { won: 0, lost: 0 };
    let previews = 0;
    let truths = 0;
    let steps = 0;
    let rewinds = 0;
    let undos = 0;
    for (let i = 0; i < BATTLES; i++) {
      const initial = seededBattle(rules, `soak/${i}`, { map: maps[i % maps.length] });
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
    expect(outcomes.won + outcomes.lost).toBe(BATTLES);
    expect(outcomes.won).toBeGreaterThan(0);
    // Per battle: over 5 previews, 2.5 truths and 10 steps (1000, 500 and 2000 of 200).
    expect(previews).toBeGreaterThan(BATTLES * 5);
    expect(truths).toBeGreaterThan(BATTLES * 2.5);
    // The bot exercised the rule-action undo paths too.
    expect(rewinds).toBeGreaterThan(5);
    expect(undos).toBeGreaterThan(5);
    expect(steps).toBeGreaterThan(BATTLES * 10);
  }, 600_000);

  it('plays whole real runs (run actions included) without touching a frozen state', () => {
    const rules = countingRules(realRules());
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
