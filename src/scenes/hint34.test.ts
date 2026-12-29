// hint34 (panel 23i-a): the Hint names every hero its step hurts, with the board chip's numbers,
// and never says "Tap End turn." while a hero can still act.
import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { hintOutlook, hintPlan } from '../game/controller';
import type { HintPlan } from '../game/controller/assist';
import { chooseBotAction } from '../game/controller/bot';
import { addDays } from '../game/daily/date';
import { dailySetup } from '../game/daily/setup';
import { createRules } from '../rules';
import { createRng } from '../rules/rng';
import type { GameState, UnitId } from '../rules/types';
import { describeHint, HINT_KEPT_WORDS, wordCount } from '../ui/hint';
import { tutorialRunBattle } from './flow';
import { peekWarn } from './peek';

const content = loadContent();
const rules = createRules(content);
const nameOf = (u: UnitId): string => HEROES[u as keyof typeof HEROES]?.name ?? u;

const daily = (date: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(dailySetup(content, date).battle),
  });

/** A bot that wanders (not the Hint's own line), asking the Hint at every state on the way. */
function wander(s0: GameState, seed: string, see: (s: GameState, plan: HintPlan) => void): void {
  let s = s0;
  const rng = createRng(seed);
  for (let g = 0; g < 200 && s.battle?.phase === 'player'; g++) {
    const plan = hintPlan(rules, s, null);
    if (plan) see(s, plan);
    const a = chooseBotAction(rules, s, rng, { rewindChance: 0, undoChance: 0 });
    if (!a) break;
    s = rules.applyAction(s, a).state;
  }
}

/** Every hero's health the step's own preview takes, in event order: the chip's numbers. */
function chip(s: GameState, plan: HintPlan): Map<UnitId, number> {
  const out = new Map<UnitId, number>();
  let at = s;
  for (const a of [plan.action, plan.follow]) {
    if (!a) continue;
    const v = rules.previewAction(at, a);
    for (const e of v.events) {
      const u = at.battle!.units.find((w) => w.id === (e as { unit?: string }).unit);
      if (e.type === 'damage' && e.amount > 0 && u?.side === 'wright')
        out.set(u.id, (out.get(u.id) ?? 0) + e.amount);
    }
    at = v.state;
  }
  return out;
}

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
      if (plan?.kind !== 'step' || !plan.action) break;
      prev = plan;
      s = rules.applyAction(s, plan.action).state;
    }
    if (s.battle?.phase === 'player') s = endTurn(s);
  }
  return s;
}

/** The first battles of a Hint-led campaign run, each deployed. */
function campaign(seed: string, n: number): GameState[] {
  const out: GameState[] = [];
  let s = rules.autoDeploy(tutorialRunBattle(rules, seed));
  for (let k = 0; k < n; k++) {
    out.push(s);
    s = playByHint(s);
    for (let g = 0; g < 30; g++) {
      if (s.run?.stage === 'battle' && s.battle?.phase === 'player') break;
      const legal = rules.legalActions(s);
      if (!legal.length) break;
      s = rules.applyAction(s, legal[0]!).state;
    }
    s = rules.autoDeploy(s);
  }
  return out;
}

const BOARDS: [string, GameState][] = [
  ...Array.from({ length: 12 }, (_, i) => addDays('2026-12-20', i)).map(
    (d): [string, GameState] => [d, daily(d)],
  ),
  ...[0, 1, 2].flatMap((i) =>
    campaign(`h34c${i}`, 4).map((s, k): [string, GameState] => [`run${i}-b${k + 1}`, s]),
  ),
];

describe('hint34: the hero price', () => {
  it('names every hurt hero with the chip numbers, also when the step only swaps a hit', () => {
    let hurtSteps = 0;
    let swapped = 0;
    let multi = 0;
    const bad: string[] = [];
    const see = (d: string) => (s: GameState, plan: HintPlan) => {
      if (plan.kind !== 'step' || !plan.action) return;
      const want = chip(s, plan);
      if (!want.size) return;
      hurtSteps++;
      if (want.size > 1) multi++;
      // The bug: judge() nets the step's hit against the coming turn's, so a hit that
      // replaces one the Drowned would land anyway costs nothing and went unsaid.
      const net = new Map((plan.cost ?? []).filter((c) => !c.next).map((c) => [c.unit, c.damage]));
      if ([...want].some(([u, n]) => net.get(u) !== n)) swapped++;
      expect(plan.gain?.hurt?.map((h) => [h.unit, h.damage])).toEqual([...want]);
      const text = describeHint(s, plan, true, 2)?.text ?? '';
      for (const [u, n] of want)
        if (!text.includes(`${nameOf(u)} −${n}`)) bad.push(`${d} ${text} (${u} −${n})`);
      // hint37: the gain leads the price, both kept, so a line may run past ten words.
      expect(wordCount(text), text).toBeLessThanOrEqual(HINT_KEPT_WORDS);
      // The words read as the chip reads: "Osric −1, Hesper −1".
      const said = peekWarn({ allies: [...want].map(([id, n]) => ({ id, n })) as never });
      if (!text.includes(said)) bad.push(`${d} ${text} (chip ${said})`);
    };
    BOARDS.forEach(([d, s], i) => {
      playByHint(s, see(d));
      wander(s, `h34-${i}`, see(d));
    });
    expect(bad).toEqual([]);
    expect(hurtSteps).toBeGreaterThan(5);
    expect(swapped, 'the netted case is in the sample').toBeGreaterThan(0);
    expect(multi, 'a two-hero price is in the sample').toBeGreaterThan(0);
  }, 300_000);
});

describe('hint34: End turn only when nothing useful is left', () => {
  it('names every idle hero, in ten words or fewer, and never says "Tap End turn" over them', () => {
    let idle = 0;
    let many = 0;
    const bad: string[] = [];
    const see = (d: string) => (s: GameState, plan: HintPlan) => {
      // calm16: the calm opening turn reads "All set. Tap Ready." (no hero is "idle" then: Ready
      // is the call to action from the start, and nothing can hit yet).
      if ((plan.kind !== 'safe' && plan.kind !== 'helpless') || s.battle?.calm) return;
      const text = describeHint(s, plan, true, 1)?.text ?? '';
      const free = plan.idle ?? [];
      if (!free.length) return;
      idle++;
      if (free.length > 1) many++;
      // words36: idle lines end "Tap End turn." too, but are never the bare End turn line.
      const end = t('hint.endTurn', { head: '' }).trim();
      const before = text.slice(0, text.length - end.length);
      if (text.endsWith(end) && !before.includes(':')) bad.push(`${d} ${text}`);
      if (text !== t('hint.idleAll', { head: `${text.split('.')[0]}.` }))
        for (const u of free) if (!text.includes(nameOf(u))) bad.push(`${d} ${text} (${u})`);
      expect(wordCount(text), text).toBeLessThanOrEqual(10);
    };
    BOARDS.forEach(([d, s], i) => {
      playByHint(s, see(d));
      wander(s, `h34-${i}`, see(d));
    });
    expect(bad).toEqual([]);
    expect(idle).toBeGreaterThan(0);
    expect(many, 'two idle heroes are in the sample').toBeGreaterThan(0);
  }, 300_000);

  it('two or three idle heroes: "nothing useful left", never the bare End turn line', () => {
    const s = endTurn(BOARDS[0]![1]);
    expect(s.battle?.calm).toBeFalsy();
    const none = { action: null, follow: null, after: 0, kills: 0 } as const;
    for (const idle of [
      ['osric', 'hesper'],
      ['wren', 'osric', 'hesper'],
    ]) {
      const f = describeHint(s, { ...none, kind: 'safe', risk: 0, idle })!;
      expect(f.text).not.toBe(t('hint.endTurn', { head: t('hint.safe') }));
      // words36: the short line drops the head, so even three names fit in ten words.
      for (const u of idle) expect(f.text).toContain(nameOf(u));
      expect(f.text.endsWith(t('hint.endTurn', { head: '' }).trim())).toBe(true);
      expect(wordCount(f.text), f.text).toBeLessThanOrEqual(10);
    }
    // No hero left to act: then, and only then, the bare End turn line.
    expect(describeHint(s, { ...none, kind: 'safe', risk: 0, idle: [] })!.text).toBe(
      t('hint.endTurn', { head: t('hint.safe') }),
    );
  });
});

describe('hint34: the ★ note and the line agree (panel 23i-b #4)', () => {
  it('on a turn the Hint misses the ★, its ★-only steps give way to a plain plan', () => {
    const claims = [t('hint.bonusSetup'), t('hint.hold')];
    let routed = 0;
    let prev: HintPlan | null = null;
    let s = daily('2026-12-28');
    // Daily 12-28 (chain kill) is the panel's board: the reading says "missed" from turn 1, and
    // on turn 3 the planner keeps a Drowned for the ★ ("Sets up ★."), then holds.
    for (let g = 0; g < 60 && s.battle?.phase === 'player'; g++) {
      const plan = hintPlan(rules, s, prev);
      if (plan?.route && hintOutlook(rules, s, null) === true) {
        routed++;
        expect(describeHint(s, plan, true, 2)?.text ?? '').toMatch(/★/);
        const plain = hintPlan(rules, s, prev, null, { bonus: false })!;
        expect(plain.route).toBeUndefined();
        const text = describeHint(s, plain, true, 2)?.text ?? '';
        for (const c of claims) expect(text).not.toContain(c);
      }
      if (plan?.kind === 'step' && plan.action) {
        prev = plan;
        s = rules.applyAction(s, plan.action).state;
      } else {
        prev = null;
        s = endTurn(s);
      }
    }
    expect(routed).toBeGreaterThan(0);
  });
});
