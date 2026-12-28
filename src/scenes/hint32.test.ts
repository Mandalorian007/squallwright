// hint32 (panels 23h-a and 23h-b): the Hint's own move is never scolded, its move wording is one
// wording, the ★ note comes on the first tap, and "close in" heads for where the Drowned rise.
import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '../content';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { escapeRe } from '../content/testing';
import { hintOutlook, hintPlan } from '../game/controller';
import type { HintPlan } from '../game/controller/assist';
import { addDays } from '../game/daily/date';
import { dailySetup } from '../game/daily/setup';
import { createRules } from '../rules';
import { bonusChip } from '../rules/goals';
import type { AbilityId, GameState, UnitId } from '../rules/types';
import { describeHint } from '../ui/hint';
import { flowHint } from './battle-model';
import { tutorialRunBattle } from './flow';
import { canHelp, helpsFromHere } from './guide-truth';

const content = loadContent();
const rules = createRules(content);
const nameOf = (u: UnitId): string => HEROES[u as keyof typeof HEROES]?.name ?? u;
const abil = (a: AbilityId): string => a;

const daily = (date: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(dailySetup(content, date).battle),
  });

const endTurn = (s: GameState): GameState => {
  const legal = rules.legalActions(s);
  return rules.applyAction(s, legal.find((a) => a.type === 'endTurn') ?? legal[0]!).state;
};

/** Follow the Hint to the end of the battle; `see` gets each state and its plan. */
function playByHint(s0: GameState, see?: (s: GameState, plan: HintPlan) => void): GameState {
  let s = s0;
  for (let guard = 0; guard < 60 && s.battle?.phase === 'player'; guard++) {
    let prev: HintPlan | null = null;
    for (let n = 0; n < 10 && s.battle?.phase === 'player'; n++) {
      const plan = hintPlan(rules, s, prev);
      if (plan) see?.(s, plan);
      if (!plan || plan.kind !== 'step' || !plan.action) break;
      prev = plan;
      s = rules.applyAction(s, plan.action).state;
    }
    if (s.battle?.phase === 'player') s = endTurn(s);
  }
  return s;
}

/** The second battle of a Hint-led run (B2 Sluice), deployed. */
function sluice(seed: string): GameState {
  let s = rules.autoDeploy(tutorialRunBattle(rules, seed));
  s = playByHint(s);
  for (let g = 0; g < 20; g++) {
    if (s.run?.stage === 'battle' && s.battle && s.battle.phase !== 'won') break;
    s = rules.applyAction(s, rules.legalActions(s)[0]!).state;
  }
  return rules.autoDeploy(s);
}

const DAYS = Array.from({ length: 12 }, (_, d) => addDays('2026-12-25', d));

describe('hint32 #1: a move that reaches nothing is not scolded', () => {
  it('after the Hint\'s own "close in" move the line says the hero is set, never "Undo"', () => {
    const undo = escapeRe(t('model.undoPick', { lead: '' }).trim().split(',')[0]!);
    let seen = 0;
    let said = 0;
    for (const date of DAYS) {
      playByHint(daily(date), (s, plan) => {
        const a = plan.action;
        if (!plan.approach || a?.type !== 'move') return;
        const after = rules.applyAction(s, a).state;
        const legal = rules.legalActions(after);
        const own = legal.find((x) => x.type === 'ability' && x.unit === a.unit);
        const line =
          flowHint(
            after,
            legal,
            { unit: a.unit, ability: own?.type === 'ability' ? own.ability : null, armed: null },
            'touch',
            abil,
            nameOf,
            undefined,
            {
              helps: (u: UnitId) => canHelp(rules, after, u),
              helpsHere: (u: UnitId) => helpsFromHere(rules, after, u),
            },
          ) ?? '';
        const set = t('model.setLast', { who: nameOf(a.unit) }).split('.')[0]!;
        expect(line, `${date}: ${line}`).not.toMatch(new RegExp(undo));
        // "Set", or her aim line where the new tile still gives her something to do.
        if (line.includes(`${set}.`)) said++;
        seen++;
      });
    }
    expect(seen).toBeGreaterThan(3);
    expect(said).toBeGreaterThan(0);
  });

  it('the set line names what is next: another hero who can help, or End turn', () => {
    const who = 'Osric';
    expect(t('model.setEnd', { who })).toBe('Osric is set. End turn or use another hero.');
    expect(t('model.setLast', { who })).toBe('Osric is set. Tap End turn.');
  });
});

describe('hint32 #5: one wording for a hinted move', () => {
  it('every move line of a month of dailies says "to the arrow", never "there"', () => {
    const arrow = t('hint.move', { who: '' })
      .replace(/^\S+\s+/, '')
      .replace(/\.$/, '');
    let moves = 0;
    for (const date of DAYS) {
      playByHint(daily(date), (s, plan) => {
        if (plan.kind !== 'step' || plan.action?.type !== 'move') return;
        const f = describeHint(s, plan, true, 2);
        expect(f?.text, date).toContain(arrow.trim());
        expect(f?.text, date).not.toMatch(/\bthere\b/);
        moves++;
      });
    }
    expect(moves).toBeGreaterThan(10);
  });
});

describe('hint32 #2: the first Hint tap is honest about the ★', () => {
  it('the outlook is what following the Hint does, on every daily with a kill goal', () => {
    let out = 0;
    let earned = 0;
    for (const date of DAYS) {
      const s0 = daily(date);
      const kind = s0.battle?.bonus?.kind;
      const o = hintOutlook(rules, s0);
      if (kind === 'quick' || kind === 'noHurt' || !kind) {
        expect(o, date).toBeNull();
        continue;
      }
      const end = playByHint(s0);
      expect(end.battle?.phase, date).toBe('won');
      expect(o, date).toBe(bonusChip(end.battle!) !== 'done');
      if (o) out++;
      else earned++;
    }
    expect(out).toBeGreaterThan(0);
    expect(earned).toBeGreaterThan(0);
  });

  it('floodmeadow 12-28 (two water bolts): said on turn 1, before any hero is spent', () => {
    const s0 = daily('2026-12-28');
    expect(s0.battle?.turn).toBe(1);
    const first = hintPlan(rules, s0)!;
    expect(first.kind).toBe('step');
    // The planner itself cannot say so yet (the calm turn has no Drowned to judge)…
    expect(first.bonusOut).toBeFalsy();
    // …the outlook can, and the first tap's line carries it.
    expect(hintOutlook(rules, s0)).toBe(true);
    const line = describeHint(s0, { ...first, bonusOut: true }, true, 1)?.text ?? '';
    expect(line).toContain(t('hint.need.chainKill'));
    expect(line).toContain('★');
  });

  it('is counted in plans, not time: a fast clock gives the same answer', () => {
    const days = ['2026-12-27', '2026-12-28', '2026-12-30'];
    const steady = days.map((d) => hintOutlook(rules, daily(d)));
    let now = 0;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => {
      now += 20;
      return now;
    });
    const fast = days.map((d) => hintOutlook(rules, daily(d)));
    spy.mockRestore();
    expect(fast).toEqual(steady);
  });
});

describe('hint32 #4: "close in" heads for where the Drowned will rise', () => {
  it('with no Drowned up, every close-in move ends nearer a spawn mark', () => {
    let seen = 0;
    for (const date of DAYS) {
      const s = daily(date);
      const b = s.battle!;
      if (b.units.some((u) => u.side === 'drowned')) continue;
      const marks = b.spawns.filter((m) => !m.hidden);
      if (marks.length === 0) continue;
      const gap = (x: number, y: number) =>
        Math.min(...marks.map((m) => Math.abs(m.x - x) + Math.abs(m.y - y)));
      const plan = hintPlan(rules, s)!;
      if (!plan.approach || plan.action?.type !== 'move') continue;
      const u = b.units.find((x) => x.id === (plan.action as { unit: string }).unit)!;
      expect(gap(plan.action.x, plan.action.y), date).toBeLessThan(gap(u.x, u.y));
      seen++;
    }
    expect(seen).toBeGreaterThan(3);
  });

  it('B2 Sluice by Hint: both houses stand and the chasm push is made, on 12 seeds', () => {
    for (let i = 0; i < 12; i++) {
      const s0 = sluice(`hint32-${i}`);
      expect(s0.battle?.bonus?.kind).toBe('fallKill');
      const end = playByHint(s0);
      expect(end.battle?.phase, `seed ${i}`).toBe('won');
      expect(end.battle?.stats.housesHit, `seed ${i}`).toBe(0);
      expect(bonusChip(end.battle!), `seed ${i}`).toBe('done');
    }
  });
});
