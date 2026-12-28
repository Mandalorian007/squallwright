// gap33b: the battle scene reads the Hint's outlook and its first plan ahead, in idle time, one
// plan per slice (`outlookRun`). The read-ahead must give exactly what the tap used to compute on
// the spot: the same first plan as `hintPlan`, the same answer as `hintOutlook`, however the run
// is sliced and wherever in a turn it starts.
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { type HintPlan, hintOutlook, hintPlan, outlookRun } from '../game/controller';
import { addDays } from '../game/daily/date';
import { dailySetup } from '../game/daily/setup';
import { createRules } from '../rules';
import type { GameState } from '../rules/types';

const content = loadContent();
const rules = createRules(content);

const daily = (date: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(dailySetup(content, date).battle),
  });

const DAYS = Array.from({ length: 8 }, (_, d) => addDays('2026-12-25', d));

/** Run the read-ahead in slices of 1, 2, 3, ... steps, as idle frames would. */
function sliced(s: GameState, prev: HintPlan | null): ReturnType<typeof outlookRun> {
  const r = outlookRun(rules, s, prev);
  for (let k = 1; !r.done; k++) for (let i = 0; i < k && !r.step(); i++);
  return r;
}

describe('gap33b: the read-ahead equals the on-demand Hint', () => {
  it('first plan and outlook match at every stop of a Hint-led daily, turn by turn', () => {
    let stops = 0;
    let read = 0;
    for (const date of DAYS) {
      let s = daily(date);
      for (let guard = 0; guard < 12 && s.battle?.phase === 'player'; guard++) {
        let prev: HintPlan | null = null;
        for (let n = 0; n < 8 && s.battle?.phase === 'player'; n++) {
          const r = sliced(s, prev);
          const want = hintOutlook(rules, s, prev);
          expect(r.result, `${date} t${s.battle.turn}`).toBe(want);
          const plan = hintPlan(rules, s, prev);
          // A goal with no kill count has no playout: the tap plans on the spot.
          if (r.first !== undefined) {
            expect(r.first).toEqual(plan);
            read++;
          }
          stops++;
          if (!plan || plan.kind !== 'step' || !plan.action) break;
          prev = plan;
          s = rules.applyAction(s, plan.action).state;
        }
        if (s.battle?.phase !== 'player') break;
        const end = rules.legalActions(s).find((a) => a.type === 'endTurn');
        if (!end) break;
        s = rules.applyAction(s, end).state;
      }
    }
    expect(stops).toBeGreaterThan(40);
    expect(read).toBeGreaterThan(10);
  });

  it('a run is done at once outside the player phase', () => {
    const s = daily(DAYS[0]!);
    const mid = { ...s, battle: { ...s.battle!, phase: 'won' as const } };
    expect(outlookRun(rules, mid as GameState).done).toBe(true);
    expect(outlookRun(rules, mid as GameState).result).toBeNull();
  });

  it('stepping a finished run changes nothing', () => {
    const r = sliced(daily(DAYS[1]!), null);
    const { result, first } = r;
    expect(r.step()).toBe(true);
    expect(r.result).toBe(result);
    expect(r.first).toBe(first);
  });
});
