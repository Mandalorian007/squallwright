// fix30a (panel23f-b #5): "On the daily, Hint never earns the bonus." The daily asks the same Hint
// (assist.ts `hintPlan`) as every battle. Squall #7 (the-spit, push 2 Drowned into a chasm) is
// the case the panel hit: on the last turn the Hint chose a finishing hit that also hurt a hero
// over the clean gust that drops the last Drowned and earns the goal. Followed step by step, the
// Hint now wins that daily with the bonus.
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { createRules } from '../../rules';
import { bonusChip } from '../../rules/goals';
import type { GameState } from '../../rules/types';
import { type HintPlan, hintPlan } from '../controller/assist';
import { steadyClock } from '../controller/test/steady-clock';
import { addDays } from './date';
import { addResult, type DailyResult, emptyRecord } from './record';
import { dailySetup } from './setup';
import { streakView } from './streak';

steadyClock();
const content = loadContent();
const rules = createRules(content);

/** Play a daily by following the Hint's every step, ending the turn when it has none. */
function playByHint(date: string, seen?: HintPlan[]): GameState {
  const setup = dailySetup(content, date);
  let s: GameState = rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setup.battle),
  });
  for (let guard = 0; guard < 60; guard++) {
    const phase = s.battle?.phase;
    if (!phase || phase === 'won' || phase === 'lost') break;
    if (phase === 'player') {
      let prev: HintPlan | null = null;
      for (let n = 0; n < 10 && s.battle?.phase === 'player'; n++) {
        const plan = hintPlan(rules, s, prev);
        if (!plan || plan.kind !== 'step' || !plan.action) break;
        prev = plan;
        seen?.push(plan);
        s = rules.applyAction(s, plan.action).state;
      }
      if (s.battle?.phase !== 'player') continue;
    }
    const legal = rules.legalActions(s);
    const end = legal.find((a) => a.type === 'endTurn') ?? legal[0];
    if (!end) break;
    s = rules.applyAction(s, end).state;
  }
  return s;
}

describe('fix30a: the daily Hint earns the bonus', () => {
  // hint32: the calm turn's "close in" now heads for the spawn marks (it took whichever legal
  // move came last, and on B2 Sluice that walked Wren to a far corner and cost a house). From
  // there the-spit is won a turn sooner, before two beetles can be dropped; over the 45 dailies
  // from 12-21 the change earns 25 stars where it earned 20. Where the star is out of reach,
  // the first Hint tap now says so (hint32.test.ts).
  it('squall #7 (the-spit, chasm drops): following the Hint wins with no house hit', () => {
    expect(dailySetup(content, '2026-12-21').mapId).toBe('the-spit');
    const s = playByHint('2026-12-21');
    expect(s.battle?.phase).toBe('won');
    expect(s.battle?.stats.housesHit).toBe(0);
  });

  it('dailies where the Hint earns the bonus', () => {
    for (const date of ['2026-12-23', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-29']) {
      const s = playByHint(date);
      expect(s.battle?.phase, date).toBe('won');
      expect(bonusChip(s.battle!), date).toBe('done');
    }
  });
});

describe('fix30a: a lapsed 1-day streak is told, not reset in silence (panel23f-b #4)', () => {
  const today = '2026-12-28';
  const day = (date: string): DailyResult => ({
    date,
    mapId: 'm',
    won: true,
    reason: 'survived',
    turns: 4,
    turnLimit: 4,
    glass: 3,
    glassMax: 3,
    houses: 3,
    housesSaved: 3,
    kills: 5,
    wrightsDown: 0,
    turnLoss: [0, 0, 0, 0],
  });

  it('one day played, then a day missed: ended is 1', () => {
    const rec = addResult(emptyRecord(), day(addDays(today, -2)));
    expect(streakView(rec, today)).toMatchObject({ days: 0, state: 'none', ended: 1 });
  });

  it('played yesterday is still live, not ended; playing today clears it', () => {
    const rec = addResult(emptyRecord(), day(addDays(today, -1)));
    expect(streakView(rec, today)).toMatchObject({ days: 1, ended: 0 });
    const lapsed = addResult(emptyRecord(), day(addDays(today, -4)));
    expect(streakView(addResult(lapsed, day(today)), today)).toMatchObject({ days: 1, ended: 0 });
  });

  it('the 1-day line has its own words in both languages, with no count in them', () => {
    const en = t('hook.streak.endedOne');
    expect(en).not.toMatch(/\d/);
    expect(en.length).toBeGreaterThan(10);
    expect(en).not.toBe(t('hook.streak.ended', { days: t('hook.streak.days', { n: 1 }) }));
  });
});

describe('fix30a: Hint tells a kill it sets up from one it makes', () => {
  it("gain.kills is the steps' own; setsUp is what the coming turn adds; together the line's", () => {
    const seen: HintPlan[] = [];
    for (const d of ['2026-12-21', '2026-12-22', '2026-12-24', '2026-12-27', '2026-12-30'])
      playByHint(d, seen);
    for (const p of seen) {
      const g = p.gain;
      if (!g) continue;
      expect(g.setsUp ?? 0).toBeGreaterThanOrEqual(0);
      if (p.kills >= g.kills) expect(g.kills + (g.setsUp ?? 0)).toBe(p.kills);
    }
    expect(seen.length).toBeGreaterThan(10);
  });
});
