// daily31 (panel23g-b #1): "Following Hint caps every daily at ★★☆." The Hint judged one hero's
// step at a time and weighed the bonus goal only between steps that cost the same, so a goal that
// takes two heroes (freeze, then shatter), a set-up turn (leave the beetle for the crush) or two
// kills of one kind was met by luck. The Hint now plans toward the goal (assist.ts `routeBonus`):
// a step that sets it up for another hero or for the next turn, or ending the turn with the
// Drowned left standing, where that costs no house and no hero. Where it sees no safe way, it
// says so once (`bonusOut`).
import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '../../content';
import { createRules } from '../../rules';
import { bonusChip } from '../../rules/goals';
import type { GameState } from '../../rules/types';
import { better, type HintPlan, hintPlan, type Line } from '../controller/assist';
import { addDays } from './date';
import { dailySetup } from './setup';

const content = loadContent();
const rules = createRules(content);

interface Played {
  won: boolean;
  star: boolean;
  houses: number;
  down: number;
  plans: HintPlan[];
}

/** Play a daily by following the Hint's every step, ending the turn when it has none. */
function playByHint(date: string, bonus: boolean): Played {
  const setup = dailySetup(content, date);
  let s: GameState = rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setup.battle),
  });
  const heroes = s.battle?.units.filter((u) => u.side === 'wright').length ?? 0;
  const plans: HintPlan[] = [];
  for (let guard = 0; guard < 60; guard++) {
    const phase = s.battle?.phase;
    if (!phase || phase === 'won' || phase === 'lost') break;
    if (phase === 'player') {
      let prev: HintPlan | null = null;
      for (let n = 0; n < 10 && s.battle?.phase === 'player'; n++) {
        const plan = hintPlan(rules, s, prev, null, { bonus });
        if (plan) plans.push(plan);
        if (!plan || plan.kind !== 'step' || !plan.action) break;
        prev = plan;
        s = rules.applyAction(s, plan.action).state;
      }
      if (s.battle?.phase !== 'player') continue;
    }
    const legal = rules.legalActions(s);
    const end = legal.find((a) => a.type === 'endTurn') ?? legal[0];
    if (!end) break;
    s = rules.applyAction(s, end).state;
  }
  const b = s.battle;
  if (!b) throw new Error('no battle');
  return {
    won: b.phase === 'won',
    star: b.phase === 'won' && bonusChip(b) === 'done',
    houses: b.stats.housesHit,
    down: heroes - b.units.filter((u) => u.side === 'wright').length,
    plans,
  };
}

/** The 24 dailies fix30a counted (from 12-21), then the 7 after. */
const DAYS = Array.from({ length: 31 }, (_, d) => addDays('2026-12-21', d));

describe('daily31: the Hint plans toward the daily bonus goal', () => {
  const plain = DAYS.map((d) => playByHint(d, false));
  const routed = DAYS.map((d) => playByHint(d, true));
  const stars = (a: Played[], from: number, to: number) =>
    a.slice(from, to).filter((p) => p.star).length;

  // hint32: the counts moved when the calm turn's "close in" began to head for the spawn marks
  // (it used to take whichever legal move came last). Plain 10 → 11 and 2 → 3; routed 13 → 14
  // and 2 → 4.
  it('earns the bonus on more of the 24 dailies from 12-21 (11 plain), and the 7 after', () => {
    expect(stars(plain, 0, 24)).toBe(11);
    expect(stars(routed, 0, 24)).toBeGreaterThanOrEqual(14);
    expect(stars(plain, 24, 31)).toBe(3);
    expect(stars(routed, 24, 31)).toBeGreaterThanOrEqual(4);
  });

  it('never pays for the star: no daily of the 31 ends with more houses hit, a hero down or a loss', () => {
    DAYS.forEach((date, i) => {
      const a = plain[i] as Played;
      const b = routed[i] as Played;
      expect(b.won, date).toBe(a.won);
      expect(b.houses, date).toBeLessThanOrEqual(a.houses);
      expect(b.down, date).toBeLessThanOrEqual(a.down);
      // A goal the plain Hint met is still met.
      if (a.star) expect(b.star, date).toBe(true);
    });
  });

  it('skating-pond 12-25 keeps the house a pair of heroes would have traded for the bump (hint32)', () => {
    // The pair route weighed a hero's scratch like a house: Hesper iced a far raker for the bump
    // while the one at the houses walked in. Now a pair, too, may leave the town no worse.
    expect(routed[4]?.star).toBe(true);
    expect(routed[4]?.houses).toBe(0);
  });

  it('ice-road 12-26 (a chasm drop) and hook-gully 01-10 (a crush) are won with the ★ only by planning', () => {
    for (const i of [5, 20]) {
      expect(plain[i]?.star, DAYS[i]).toBe(false);
      expect(routed[i]?.star, DAYS[i]).toBe(true);
      expect(
        routed[i]?.plans.some((p) => p.route),
        DAYS[i],
      ).toBe(true);
    }
    // Somewhere in the month the Hint ends a turn with a Drowned left standing for the goal.
    expect(routed.some((d) => d.plans.some((p) => p.kind === 'safe' && p.route === 'hold'))).toBe(
      true,
    );
  });

  it('says so when it sees no safe way to the goal, and never on a goal no kill counts toward', () => {
    // floodmeadow 12-28 (two water-bolt kills): not reached, and said.
    expect(routed[7]?.star).toBe(false);
    expect(routed[7]?.plans.some((p) => p.bonusOut)).toBe(true);
    // the-light 12-23 (no hero hurt), sea-wall 12-24 (win by turn 4): nothing to route.
    for (const i of [2, 3]) expect(routed[i]?.plans.some((p) => p.bonusOut || p.route)).toBe(false);
  });

  it('with the planner off the Hint is the plain one: no route, nothing said', () => {
    for (const p of plain) expect(p.plans.some((x) => x.route || x.bonusOut)).toBe(false);
  });
});

describe('daily31: the Hint is the same on every device', () => {
  it('a clock that runs fast (a slow phone, a loaded machine) names the same steps', () => {
    // The planner counts its work; it reads the clock only as a far safety net.
    const days = [DAYS[4], DAYS[6], DAYS[7], DAYS[20]] as string[];
    const steady = days.map((d) => playByHint(d, true));
    let now = 0;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => {
      now += 20;
      return now;
    });
    const slow = days.map((d) => playByHint(d, true));
    spy.mockRestore();
    slow.forEach((p, i) => {
      expect(p.star, days[i]).toBe(steady[i]?.star);
      expect(
        p.plans.map((x) => [x.kind, x.route, x.action]),
        days[i],
      ).toEqual(steady[i]?.plans.map((x) => [x.kind, x.route, x.action]));
    });
  });
});

describe('daily31: the Hint spares the house (panel23g-b #7, B3 T2)', () => {
  const line = (over: Partial<Line>): Line =>
    ({ steps: [1], load: 1, after: 0, kills: 1, hits: 0, bossHits: 0, bonus: 0, ...over }) as Line;

  it('at the same load, a line that costs a heart beats a line that costs a house', () => {
    // Gust from where Osric stands: kills the beetle, Hesper −1.
    const heart = line({ after: 0 });
    // Move, then Gust: throws the beetle into a house, and hits harder on the way.
    const house = line({ after: 1, hits: 3, steps: [1, 2] as never });
    expect(better(heart, house)).toBe(true);
    expect(better(house, heart)).toBe(false);
  });

  it('a hero going down is not the same load, and still loses to the house', () => {
    const down = line({ after: 0, load: 21 });
    const house = line({ after: 1, load: 1 });
    expect(better(house, down)).toBe(true);
  });
});
