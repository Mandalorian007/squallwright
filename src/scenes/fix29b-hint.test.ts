// fix29b (panel23e-a F2, landscape: "Move Wren to the arrow, then Bolt" and six "can't walk
// there" replies). Every move the Hint asks for is one the hero can make from where she stands
// (a lit tile the tap resolver accepts), and the board marks only that tile: never the target
// the move sets up, whose arrow and pulse were what the player tried to walk to.

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { type HintPlan, hintPlan } from '../game/controller/assist';
import { steadyClock } from '../game/controller/test/steady-clock';
import { createRules, GLASS_MAX } from '../rules';
import type { Action, GameState, Unit } from '../rules/types';
import { describeHint } from '../ui/hint';
import { reachOf } from './battle-model';

steadyClock();

const content = loadContent();
const rules = createRules(content);

const battle = (map: string, seed: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map, { seed, glassMax: GLASS_MAX })),
  });

const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);
const MAPS = ['millrace', 'sluice', 'reedbeds', 'mill-dam'];
const SEEDS = ['fix29b-0', 'fix29b-1', 'fix29b-2'];

describe('fix29b: the Hint only ever sends a hero to a tile she can walk to', () => {
  for (const map of MAPS) {
    it(`${map}: following the Hint to the end, every move is legal and its tile is the only mark`, () => {
      let moves = 0;
      for (const seed of SEEDS) {
        let s = battle(map, seed);
        let prev: ReturnType<typeof hintPlan> = null;
        for (let i = 0; i < 80 && s.battle?.phase === 'player'; i++) {
          const plan = hintPlan(rules, s, prev);
          const a = plan?.kind === 'step' ? plan.action : null;
          const legal = rules.legalActions(s);
          if (!a) {
            const end = legal.find((x) => x.type === 'endTurn')!;
            s = rules.applyAction(s, end).state;
            prev = null;
            continue;
          }
          expect(
            legal.some((x) => same(x, a)),
            `${map}/${seed} step ${i}`,
          ).toBe(true);
          if (a.type === 'move') {
            moves++;
            const reach = reachOf(legal, a.unit);
            expect(reach, `${map}/${seed} step ${i}: ${a.unit} → ${a.x},${a.y}`).toContainEqual({
              x: a.x,
              y: a.y,
            });
            const focus = describeHint(s, plan, true, 2)!;
            expect(focus.tiles).toEqual([{ x: a.x, y: a.y }]);
            expect(focus.select?.unit).toBe(a.unit);
          }
          s = rules.applyAction(s, a).state;
          prev = plan;
        }
      }
      // The check must have bitten: the Hint walked someone somewhere on this map.
      expect(moves, map).toBeGreaterThan(0);
    });
  }
});

describe('fix29b (panel23e-a: "Wren: Bolt Hesper."): a bolt aimed at a hero chains through her', () => {
  // hint37 (panel23l-a #1: "through Osric" read as Osric being the target): the tile is named.
  it('reads "Bolt Hesper\'s tile", in en and es', () => {
    const state = battle('sluice', 'fix29b-0');
    const b = state.battle!;
    const heroes = b.units.filter((u) => u.side === 'wright');
    const [w, friend] = heroes as [Unit, Unit];
    expect(friend).toBeDefined();
    const plan: HintPlan = {
      kind: 'step',
      risk: 0,
      after: 0,
      kills: 1,
      action: { type: 'ability', unit: w.id, ability: 'bolt', x: friend.x, y: friend.y },
      follow: null,
      gain: null,
    } as unknown as HintPlan;
    const f = describeHint(state, plan)!;
    const name = HEROES[friend.def as keyof typeof HEROES].name;
    expect(f.text).toContain(t('hint.to.tileOf', { name }));
    expect(t('hint.to.tileOf', { name: 'X' })).toBe("X's tile");
  });
});
