// hint9 (critic8 P0): on Daily #7 the Hint walked Wren onto a wind stripe by a chasm and then
// said "Every house is safe"; End turn slid Wren in. A fall emits no `damage`, so the solver
// priced it at nothing. The Hint must never suggest a step that loses a hero when ending the turn
// keeps everyone up, and must never call a turn safe over a hero the forecast takes.

import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
import { createRules } from '../../rules';
import { risenOpening } from '../../rules/testing';
import type { Action, GameState } from '../../rules/types';
import { doomedHeroes, type HintPlan, hintPlan } from '../controller/assist';
import { steadyClock } from '../controller/test/steady-clock';
import oldNeedles from './daily7-needles.json';
import { addDays } from './date';
import { dailySetup } from './setup';

// The Hint's time box would close early on a loaded machine: the full search, every time.
steadyClock();

// stars18: Needles' houses and openings moved off the spawn edge; Daily #7 keeps the old board.
const live = loadContent();
// regions2: the squall's pool grew, so its deal moved; Daily #7 still falls on Needles here (the
// loadout and weather draws are their own streams and don't depend on the pool).
const regions = Object.fromEntries(
  Object.entries(live.regions).map(([id, r]) => [
    id,
    { ...r, mapPool: id === 'gale-cliffs' ? ['needles'] : id === 'reedwater' ? r.mapPool : [] },
  ]),
);
const content = {
  ...live,
  regions,
  maps: { ...live.maps, needles: { ...live.maps.needles, ...oldNeedles } },
} as typeof live;
const rules = createRules(content);

const daily = (date: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(dailySetup(content, date).battle),
  });

/** length12: Needles' deploy tiles moved off the wind stripes, so pin the Daily #7 squad where it stood. */
const OLD_DAILY7 = { wren: [3, 6], osric: [3, 4], hesper: [4, 4] } as Record<
  string,
  [number, number]
>;
function pinDaily7(g: GameState): GameState {
  // calm16: the pinned board is the old turn 1, with the Drowned already up.
  const s = risenOpening(content, g);
  const b = s.battle!;
  return {
    ...s,
    battle: {
      ...b,
      units: b.units.map((u) =>
        OLD_DAILY7[u.id] ? { ...u, x: OLD_DAILY7[u.id]![0], y: OLD_DAILY7[u.id]![1] } : u,
      ),
    },
  };
}

/** Follow every hint of the turn; returns the state where the Hint stops giving steps. */
function hintTurn(s: GameState, check: (before: GameState, plan: HintPlan) => void): GameState {
  let prev: HintPlan | null = null;
  for (let n = 0; n < 8 && s.battle?.phase === 'player'; n++) {
    const plan = hintPlan(rules, s, prev);
    if (!plan) break;
    check(s, plan);
    if (plan.kind !== 'step' || !plan.action) break;
    prev = plan;
    s = rules.applyAction(s, plan.action).state;
  }
  return s;
}

describe('hint9: the Hint never loses a hero to the weather', () => {
  it('Daily #7 (2026-12-21): Wren is never walked onto the wind stripe by the chasm', () => {
    const s0 = daily('2026-12-21');
    expect(doomedHeroes(rules, s0)).toEqual([]);
    const end = hintTurn(s0, () => {});
    // The whole hinted turn keeps every hero up through the wind and the Drowned.
    expect(doomedHeroes(rules, end)).toEqual([]);
    const f = rules.forecastTurn(end);
    expect(f.events.some((e) => e.type === 'wrightDown')).toBe(false);
  });

  it('across many dailies: a step never dooms a hero the turn kept, and "safe" is never said over one', () => {
    let start = '2026-12-15';
    let checked = 0;
    for (let d = 0; d < 24; d++, start = addDays(start, 1)) {
      let s = daily(start);
      for (let turn = 0; turn < 2 && s.battle?.phase === 'player'; turn++) {
        s = hintTurn(s, (before, plan) => {
          checked++;
          const was = doomedHeroes(rules, before).length;
          if (plan.kind === 'step' && plan.action) {
            let after = rules.previewAction(before, plan.action).state;
            if (plan.follow && after.battle?.phase === 'player') {
              const legal = rules.legalActions(after);
              const f = plan.follow;
              if (legal.some((a) => JSON.stringify(a) === JSON.stringify(f)))
                after = rules.previewAction(after, f).state;
            }
            const now = doomedHeroes(rules, after).length;
            expect(
              now,
              `${start} t${before.battle?.turn}: ${JSON.stringify(plan.action)}`,
            ).toBeLessThanOrEqual(was);
          } else {
            // safe / helpless: the plan carries every hero the forecast takes.
            expect(plan.doomed ?? []).toEqual(doomedHeroes(rules, before));
          }
        });
        const endTurn = rules.legalActions(s).find((a: Action) => a.type === 'endTurn');
        if (!endTurn) break;
        s = rules.applyAction(s, endTurn).state;
      }
    }
    expect(checked).toBeGreaterThan(40);
  });

  it('a safe/helpless plan names the hero the wind will drop (forecast equals result)', () => {
    // Walk Wren onto the stripe by hand, as the old hint did, and spend every hero.
    let s = pinDaily7(daily('2026-12-21'));
    const play = (a: Action) => {
      s = rules.applyAction(s, a).state;
    };
    // kit11: Osric's Gust nudges Hesper a tile east, then her Rime shatters the beetle by her.
    play({ type: 'ability', unit: 'osric', ability: 'gust', x: 4, y: 4 });
    play({ type: 'ability', unit: 'hesper', ability: 'rime', x: 5, y: 5 });
    play({ type: 'move', unit: 'wren', x: 2, y: 4 });
    play({ type: 'ability', unit: 'wren', ability: 'bolt', x: 2, y: 2 });
    const plan = hintPlan(rules, s)!;
    expect(plan.kind).not.toBe('step');
    expect(plan.doomed).toEqual([{ unit: 'wren', falls: true }]);
    // And the result agrees: End turn drops Wren.
    const r = rules.applyAction(s, { type: 'endTurn' });
    expect(r.events.some((e) => e.type === 'wrightDown' && e.unit === 'wren')).toBe(true);
    expect(r.events.some((e) => e.type === 'fall' && e.unit === 'wren')).toBe(true);
  });
});
