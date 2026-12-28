// @vitest-environment happy-dom
// guard35 (panel23j-a #1 and #3): the Hint, End turn's confirm and the command line share one
// meaning of "a hero with something useful to do" (`usefulHero`); the ★ note and the line after
// it agree; the hidden ★ live line belongs to the battle.
import { MemoryStorage } from '@thunderclap-engine/engine/save';
import { createOverlay } from '@thunderclap-engine/engine/ui';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { hintOutlook, hintPlan, outlookRun, usefulHero } from '../game/controller';
import type { HintPlan } from '../game/controller/assist';
import { addDays } from '../game/daily/date';
import { dailySetup } from '../game/daily/setup';
import type { SwCtx } from '../game/engine';
import type { UiIntent } from '../game/view';
import { createRules } from '../rules';
import type { GameState, UnitId } from '../rules/types';
import { describeHint } from '../ui/hint';
import { createHud, type HudLayer } from '../ui/hud';
import { starNote } from './battle/star-note';
import { canStillAct, flowHint, type Selection } from './battle-model';
import { tutorialRunBattle } from './flow';

const content = loadContent();
const rules = createRules(content);
const nameOf = (u: UnitId): string => HEROES[u as keyof typeof HEROES]?.name ?? u;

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

/** The battles of a Hint-led campaign's first region, each deployed. */
function campaign(seed: string): GameState[] {
  const out: GameState[] = [];
  let s = rules.autoDeploy(tutorialRunBattle(rules, seed));
  for (let k = 0; k < 4; k++) {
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

const daily = (date: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(dailySetup(content, date).battle),
  });

const BOARDS: GameState[] = [
  ...['g35a', 'g35b'].flatMap(campaign),
  ...[0, 1, 2, 3].map((i) => daily(addDays('2026-12-24', i))),
];

describe('guard35: one meaning of "something useful to do"', () => {
  it('usefulHero: the step’s own hero; nobody for any plan that is not a step; no plan, no verdict', () => {
    const none = { follow: null, risk: 0, after: 0, kills: 0 } as const;
    const step: HintPlan = {
      ...none,
      kind: 'step',
      action: { type: 'ability', unit: 'osric', ability: 'gust', x: 1, y: 1 },
    };
    expect(usefulHero(step)).toBe('osric');
    expect(usefulHero({ ...step, action: { type: 'move', unit: 'wren', x: 0, y: 0 } })).toBe(
      'wren',
    );
    for (const kind of ['safe', 'helpless'] as const)
      expect(usefulHero({ ...none, kind, action: null, idle: ['wren', 'osric'] })).toBeNull();
    expect(usefulHero({ ...none, kind: 'safe', action: null, route: 'hold' })).toBeNull();
    expect(usefulHero(null)).toBeUndefined();
    expect(usefulHero(undefined)).toBeUndefined();
  });

  it('on real turns: a line that names idle heroes always has no useful hero, a step always its own', () => {
    let idleLines = 0;
    let steps = 0;
    const bad: string[] = [];
    for (const b of BOARDS)
      playByHint(b, (s, plan) => {
        const v = usefulHero(plan);
        const text = describeHint(s, plan, true, 2)?.text ?? '';
        if (plan.kind === 'step') {
          steps++;
          const a = plan.action as { unit: string };
          if (v !== a.unit) bad.push(`step ${text}: ${v}`);
          // The hero the Hint names can still act: End turn's confirm can name them.
          if (!canStillAct(rules.legalActions(s), s).includes(a.unit)) bad.push(`spent ${a.unit}`);
        } else {
          if ((plan.idle ?? []).length > 0) idleLines++;
          if (v !== null) bad.push(`idle ${text}: ${v}`);
        }
      });
    expect(bad).toEqual([]);
    expect(steps).toBeGreaterThan(20);
    expect(idleLines, 'the "nothing useful left" line is in the sample').toBeGreaterThan(0);
  }, 300_000);
});

describe('guard35: the command line never sends the player to a hero with nothing useful', () => {
  it('with the Hint saying nobody, a hero just set says "Tap End turn", never "Tap X next"', () => {
    // A board where the Hint says nothing useful is left and a hero has moved without acting.
    let found: { s: GameState; who: UnitId } | null = null;
    for (const b of BOARDS) {
      if (found) break;
      playByHint(b, (s, plan) => {
        if (found || plan.kind === 'step' || s.battle?.calm) return;
        const me = s.battle?.units.find((u) => u.side === 'wright' && u.moved && !u.acted);
        const others = (plan.idle ?? []).filter((id) => id !== me?.id);
        if (me && others.length > 0) found = { s, who: me.id };
      });
    }
    expect(found, 'a set hero beside an idle one is in the sample').toBeTruthy();
    const { s, who } = found!;
    const legal = rules.legalActions(s);
    const sel: Selection = { unit: who, ability: null, armed: null };
    const line = flowHint(s, legal, sel, 'touch', (a) => a, nameOf, undefined, {
      helps: () => false,
      helpsHere: () => false,
      none: () => true,
    });
    expect(line).toBe(t('model.setLast', { who: nameOf(who) }));
    // With nothing picked, no hero is named either.
    const top = flowHint(
      s,
      legal,
      { unit: null, ability: null, armed: null },
      'touch',
      (a) => a,
      nameOf,
      undefined,
      {
        helps: () => false,
        none: () => true,
      },
    );
    for (const u of s.battle!.units.filter((x) => x.side === 'wright'))
      expect(top ?? '').not.toContain(nameOf(u.id));
  }, 300_000);
});

describe('guard35: End turn’s confirm follows the Hint', () => {
  let root: HTMLElement;
  let overlay: ReturnType<typeof createOverlay>;
  let hud: HudLayer;
  let intents: UiIntent[];

  beforeEach(() => {
    root = document.createElement('div');
    document.body.append(root);
    overlay = createOverlay({ parent: root });
  });
  afterEach(() => {
    hud?.dispose();
    overlay.destroy();
    root.remove();
  });

  const mount = (s: GameState): HTMLButtonElement => {
    hud = createHud({ ui: overlay } as unknown as SwCtx, { storage: new MemoryStorage() });
    intents = [];
    hud.onIntent((i) => intents.push(i));
    hud.sync(s);
    hud.setActive?.(canStillAct(rules.legalActions(s), s));
    return root.querySelector('button.sw-end__btn') as HTMLButtonElement;
  };
  const tap = (b: HTMLButtonElement) => {
    b.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    b.click();
  };
  /** Real turns: one where the Hint says nobody has anything useful (heroes free), one a step. */
  function sample(): { idle: GameState; idlePlan: HintPlan; step: GameState; stepPlan: HintPlan } {
    let idle: [GameState, HintPlan] | null = null;
    let step: [GameState, HintPlan] | null = null;
    for (const b of BOARDS) {
      if (idle && step) break;
      playByHint(b, (s, plan) => {
        const drowned = s.battle?.units.some((u) => u.side === 'drowned');
        if (!drowned || s.battle?.calm) return;
        if (!idle && plan.kind !== 'step' && (plan.idle ?? []).length > 0 && !plan.doomed?.length)
          idle = [s, plan];
        if (!step && plan.kind === 'step' && plan.part !== 2) step = [s, plan];
      });
    }
    expect(idle && step).toBeTruthy();
    return { idle: idle![0], idlePlan: idle![1], step: step![0], stepPlan: step![1] };
  }

  it('Hint says nothing useful is left: one End turn tap ends the turn', () => {
    const { idle, idlePlan } = sample();
    const end = mount(idle);
    // The Hint's line for that turn names the heroes as idle ("…: nothing useful left.").
    expect(describeHint(idle, idlePlan, true, 1)?.unit).toBeNull();
    hud.setUseful?.(() => usefulHero(idlePlan));
    tap(end);
    expect(intents.map((i) => i.kind)).toContain('endTurn');
    expect(end.textContent).not.toContain(t('hud.end.ask'));
  }, 300_000);

  it('a hero the Hint would point at: the first tap asks, and names that hero only', () => {
    const { step, stepPlan } = sample();
    const end = mount(step);
    const who = (stepPlan.action as { unit: string }).unit;
    hud.setUseful?.(() => usefulHero(stepPlan));
    tap(end);
    expect(intents.map((i) => i.kind)).not.toContain('endTurn');
    expect(end.textContent).toContain(t('hud.end.ask'));
    const named = [
      t('hud.idle.one', { who: nameOf(who) }),
      t('hud.idle.shortOne', { who: nameOf(who) }),
    ];
    expect(
      named.some((n) => end.textContent?.includes(n)),
      end.textContent ?? '',
    ).toBe(true);
    for (const u of ['wren', 'osric', 'hesper'].filter((x) => x !== who))
      expect(end.textContent).not.toContain(nameOf(u));
    tap(end);
    expect(intents.map((i) => i.kind)).toContain('endTurn');
  }, 300_000);

  it('no Hint verdict (Tempest, no reader): the confirm counts who can still act, as before', () => {
    const { step } = sample();
    const end = mount(step);
    hud.setUseful?.(() => undefined);
    tap(end);
    expect(intents.map((i) => i.kind)).not.toContain('endTurn');
    expect(end.textContent).toContain(t('hud.end.ask'));
  }, 300_000);

  // tidy36: End turn's loud or quiet look reads the same rule (`usefulHero`), not the count.
  const loud = (b: HTMLButtonElement) => b.classList.contains('sw-hb--primary');
  it('Hint says nothing useful is left: End turn looks ready (loud), though heroes are free', () => {
    const { idle, idlePlan } = sample();
    const end = mount(idle);
    hud.setUseful?.(() => undefined);
    hud.sync(idle);
    // No verdict: free heroes keep it quiet, as before.
    expect(loud(end)).toBe(false);
    expect(end.hasAttribute('data-idle')).toBe(true);
    hud.setUseful?.(() => usefulHero(idlePlan));
    hud.sync({ ...idle });
    expect(loud(end), end.className).toBe(true);
    expect(end.hasAttribute('data-idle')).toBe(false);
  }, 300_000);

  it('a hero the Hint would point at: End turn stays quiet', () => {
    const { step, stepPlan } = sample();
    const end = mount(step);
    hud.setUseful?.(() => usefulHero(stepPlan));
    hud.sync({ ...step });
    expect(loud(end), end.className).toBe(false);
    expect(end.hasAttribute('data-idle')).toBe(true);
  }, 300_000);

  it('the ★ live line: one at most, gone when the battle is won or the HUD goes', () => {
    const s = BOARDS[1]!;
    mount(s);
    const live = () => document.querySelectorAll('[data-testid="bonus-say"]');
    expect(live().length).toBe(1);
    // A second HUD (a replay) never makes two.
    const first = hud;
    hud = createHud({ ui: overlay } as unknown as SwCtx, { storage: new MemoryStorage() });
    hud.sync(s);
    expect(live().length).toBe(1);
    first.dispose();
    expect(live().length).toBe(1);
    // Won: the line is the battle's, it goes.
    hud.setBonusOutlook?.('risk');
    const won = structuredClone(s);
    won.battle!.phase = 'won';
    hud.sync(won);
    expect(live().length).toBe(0);
    hud.sync(s);
    expect(live().length).toBe(1);
    expect(live()[0]?.textContent ?? '').not.toContain('plays safe');
    hud.dispose();
    expect(live().length).toBe(0);
  });
});

describe('guard35: the ★ note and the line after it agree (panel23j-a #3)', () => {
  it('the note names a kill, never only the bolt the next line makes', () => {
    const need = t('hint.need.chainKill');
    expect(need).not.toBe('a water bolt');
    expect(t('battle.bonus.state.risk')).not.toContain('plays safe');
    // The goal is a kill: the need says kill (en), as the card does.
    expect(need).toMatch(/kill/);
  });

  it('a step that earns the ★ is never under "Hint won’t get it"', () => {
    const memo = { told: null, turn: -1 } as const;
    expect(starNote(memo, true, false, 1).out).toBe(true);
    expect(starNote(memo, true, false, 1, true).out).toBe(false);
    expect(starNote(memo, null, true, 1, true).out).toBe(false);
  });

  it('on the Dredger: after the note, "Bolt the water" says what it does, and never claims the ★', () => {
    const boss = campaign('g35a')[3]!;
    expect(boss.battle?.bonus?.kind).toBe('chainKill');
    const earns = [t('hint.earns'), t('hint.winBonus')];
    let noted = 0;
    let water = 0;
    playByHint(boss, (s, plan) => {
      if (plan.kind !== 'step' || !plan.action) return;
      const out = hintOutlook(rules, s, null) === true;
      const line = describeHint(s, plan, true, 2)?.text ?? '';
      if (out) {
        noted++;
        // The note says the Hint misses the ★: the line after it must not say it earns it.
        for (const e of earns) expect(line, line).not.toContain(e);
      }
      const a = plan.action;
      const tile = a.type === 'ability' ? s.battle!.tiles[a.y * s.battle!.width + a.x] : undefined;
      if (a.type === 'ability' && a.ability === 'bolt' && tile?.kind === 'water') {
        water++;
        // Never the bare "Wren: Bolt the water.": the line says what the bolt does.
        if (plan.gain?.bonus !== 'earns') expect(line, line).not.toMatch(/water\.$/);
      }
    });
    expect(water).toBeGreaterThan(0);
    expect(noted + water).toBeGreaterThan(0);
  }, 300_000);
});

describe('guard35: a house the turn end hits is named (panel23j-b, boss T4)', () => {
  it('the last free hero’s step names the houses its line leaves to the Drowned', () => {
    let last = 0;
    const bad: string[] = [];
    for (const b of BOARDS)
      playByHint(b, (s, plan) => {
        if (plan.kind !== 'step' || !plan.action || s.battle?.calm) return;
        const a = plan.action as { unit: string };
        const others = s.battle!.units.some(
          (u) => u.side === 'wright' && u.id !== a.unit && u.hp > 0 && !u.acted && !u.frozen,
        );
        if (others || plan.gain?.win || plan.after <= 0) return;
        last++;
        const line = describeHint(s, plan, true, 2)?.text ?? '';
        const n = Math.max(plan.gain?.housesHit ?? 0, plan.after);
        const named =
          line.includes(t('hint.costsHouse', { n })) ||
          line.includes(t('hint.costsBoth', { n, hero: '' }).replace(/,\s*$/, ''));
        if (!named) bad.push(line);
      });
    expect(bad).toEqual([]);
    expect(last, 'a last step that leaves a house hit is in the sample').toBeGreaterThan(0);
  }, 300_000);

  it('"No hero can act" says first what ending the turn costs the town', () => {
    const s = endTurn(BOARDS[0]!);
    expect(s.battle?.calm).toBeFalsy();
    const legal = rules.legalActions(s).filter((a) => a.type === 'endTurn');
    const sel: Selection = { unit: null, ability: null, armed: null };
    const line = flowHint(s, legal, sel, 'touch', (a) => a, nameOf, undefined, { houses: 1 });
    expect(line).toBe(`${t('model.leaves', { n: 1 })} ${t('model.noneCanAct')}`);
    expect(flowHint(s, legal, sel, 'touch', (a) => a, nameOf, undefined, { houses: 0 })).toBe(
      t('model.noneCanAct'),
    );
  });
});

describe('guard35: the same tap on the same board gives the same line (panel23j-b)', () => {
  it('hintPlan and the read-ahead’s first plan agree, every time', () => {
    let n = 0;
    let ahead = 0;
    for (const b of BOARDS)
      playByHint(b, (s, plan) => {
        if (n++ % 3) return;
        expect(hintPlan(rules, s, null)).toEqual(hintPlan(rules, s, null));
        const r = outlookRun(rules, s, null);
        r.step();
        // No goal to read (met, or none): no read-ahead plan, the tap plans on the spot.
        if (r.first !== undefined) {
          ahead++;
          expect(r.first).toEqual(hintPlan(rules, s, null));
        }
        expect(describeHint(s, plan, true, 1)).toEqual(describeHint(s, plan, true, 1));
      });
    expect(n).toBeGreaterThan(10);
    expect(ahead).toBeGreaterThan(3);
  }, 300_000);
});
