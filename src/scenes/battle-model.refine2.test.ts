// refine2 (hint2): the aim line teaches the straight line; a miss finds a working tile; the
// coach line and the hero ticks read one "can still act".

import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { hintPlan } from '../game/controller/assist';
import { steadyClock } from '../game/controller/test/steady-clock';
import { createRules, GLASS_MAX } from '../rules';
import type { Action, GameState } from '../rules/types';
import { costWords, describeHint } from '../ui/hint';
import { unitShort } from '../ui/words';
import { aimLine, aimsFoesOnly, canStillAct, nearestTarget } from './battle-model';

// The Hint's time box would close early on a loaded machine: the full search, every time.
steadyClock();

const content = loadContent();
const rules = createRules(content);
const start = (map: string): GameState =>
  rules.autoDeploy({
    version: 1,
    run: null,
    battle: rules.newBattle(setupForMap(content, map, { seed: 'r2', glassMax: GLASS_MAX })),
  });

describe('aimLine', () => {
  it('names the hero, then the ability and its straight-line reach', () => {
    const aim = (who: string, name: string, reach: string) =>
      t('model.aim', { who, name, reach, tap: 'Tap', target: t('model.aimTile') });
    const tiles = (min: number, max: number) =>
      t('model.reach.tiles', { range: t('model.reach.span', { min, max }) });
    expect(aimLine('Bolt', 'bolt', { min: 1, max: 4 }, 'Wren', 'Tap')).toBe(
      aim('Wren', 'Bolt', tiles(1, 4)),
    );
    expect(aimLine('Gust', 'gust', { min: 1, max: 3 }, 'Osric', 'Tap')).toBe(
      aim('Osric', 'Gust', tiles(1, 3)),
    );
    expect(aimLine('Draft', 'draft', { min: 1, max: 1 }, 'Osric', 'Tap')).toBe(
      aim('Osric', 'Draft', t('model.reach.next')),
    );
  });
});

describe('aimsFoesOnly (tidy18: one Gust copy)', () => {
  it('a Gust that could also take a fellow hero still says "a marked Drowned"; a tile, "lit"', () => {
    const s = start('sluice');
    const units = s.battle!.units;
    const foe = units.find((u) => u.side === 'drowned' && u.hp > 0)!;
    const ally = units.find((u) => u.side === 'wright' && u.id !== 'osric')!;
    const gust = (x: number, y: number): Action => ({
      type: 'ability',
      unit: 'osric',
      ability: 'gust',
      x,
      y,
    });
    expect(aimsFoesOnly(s, [gust(foe.x, foe.y), gust(ally.x, ally.y)], 'osric', 'gust')).toBe(true);
    // Only a hero to take: nothing to say "Drowned" about.
    expect(aimsFoesOnly(s, [gust(ally.x, ally.y)], 'osric', 'gust')).toBe(false);
    // A bare tile among the targets (Bolt): "a lit tile".
    const empty = { x: -1, y: -1 };
    for (let y = 0; y < s.battle!.height && empty.x < 0; y++)
      for (let x = 0; x < s.battle!.width && empty.x < 0; x++)
        if (!units.some((u) => u.x === x && u.y === y)) Object.assign(empty, { x, y });
    expect(aimsFoesOnly(s, [gust(foe.x, foe.y), gust(empty.x, empty.y)], 'osric', 'gust')).toBe(
      false,
    );
  });
});

describe('nearestTarget', () => {
  it('prefers a target that touches the tapped unit, else the nearest', () => {
    const legal: Action[] = [
      { type: 'ability', unit: 'wren', ability: 'bolt', x: 0, y: 0 },
      { type: 'ability', unit: 'wren', ability: 'bolt', x: 5, y: 5 },
    ];
    expect(nearestTarget(legal, 'wren', 'bolt', [{ x: 4, y: 5 }])).toEqual({ x: 5, y: 5 });
    expect(
      nearestTarget(
        legal,
        'wren',
        'bolt',
        [{ x: 4, y: 5 }],
        (a) => a.type === 'ability' && a.x === 0,
      ),
    ).toEqual({ x: 0, y: 0 });
    expect(nearestTarget(legal, 'wren', 'rime', [{ x: 1, y: 1 }])).toBeNull();
  });
});

describe('canStillAct with the state', () => {
  it('counts a wright that has acted as done, as its card does', () => {
    const s = start('millrace');
    const b = s.battle!;
    const acted: GameState = {
      ...s,
      battle: { ...b, units: b.units.map((u) => (u.id === 'wren' ? { ...u, acted: true } : u)) },
    };
    const legal: Action[] = [
      { type: 'move', unit: 'wren', x: 0, y: 0 },
      { type: 'move', unit: 'osric', x: 0, y: 0 },
    ];
    expect(canStillAct(legal)).toEqual(['wren', 'osric']);
    expect(canStillAct(legal, acted)).toEqual(['osric']);
  });
});

describe('describeHint', () => {
  it('always says something concrete in the player phase', () => {
    for (const map of ['millrace', 'mill-dam', 'blowhole']) {
      let s = start(map);
      for (let t = 0; t < 3 && s.battle?.phase === 'player'; t++) {
        const f = describeHint(s, hintPlan(rules, s))!;
        expect(f.text.length, map).toBeGreaterThan(10);
        expect(f.text).not.toMatch(/No hint/);
        // flow15: the Hint shows the hero and the step but never arms it.
        if (f.kind === 'step') expect(f.select?.unit).toBeTruthy();
        if (f.kind === 'step') expect(f.select?.armed).toBeNull();
        expect(f.text.split(/\s+/).length, f.text).toBeLessThanOrEqual(10);
        const end = rules.legalActions(s).find((a) => a.type === 'endTurn')!;
        s = rules.applyAction(s, end).state;
      }
    }
  });
});

describe('costWords (refine3 #8: the hint says what a step costs)', () => {
  const now = (who: string, n: number) => t('hint.cost.now', { who, n });
  const the = (name: string) => t('hint.the', { name });
  it('names each paying hero, and says nothing for a free or older plan', () => {
    expect(costWords({})).toBe('');
    expect(costWords({ cost: [] })).toBe('');
    expect(costWords({ cost: null })).toBe('');
    expect(costWords({ cost: [{ unit: 'osric', damage: 2 }] })).toBe(
      ` ${now(HEROES.osric.name, 2)}.`,
    );
    expect(
      costWords({
        cost: [
          { unit: 'wren', damage: 1 },
          { unit: 'hesper', damage: 0 },
          { unit: 'osric', damage: 3 },
        ],
      }),
    ).toBe(
      ` ${t('hint.and', { list: now(HEROES.wren.name, 1), last: now(HEROES.osric.name, 3) })}.`,
    );
  });

  it("skip12 (critic11 P1): a cost paid on the Drowned's turn says when and from whom", () => {
    expect(costWords({ cost: [{ unit: 'hesper', damage: 2, next: true, by: 'anchor' }] })).toBe(
      ` ${t('hint.cost.nextFrom', { who: HEROES.hesper.name, n: 2, foe: the(content.units.anchor!.name.replace(/^The /, '')) })}.`,
    );
    expect(costWords({ cost: [{ unit: 'wren', damage: 1, next: true, by: 'beetle' }] })).toBe(
      ` ${t('hint.cost.nextFrom', { who: HEROES.wren.name, n: 1, foe: the(unitShort('beetle')) })}.`,
    );
    expect(costWords({ cost: [{ unit: 'osric', damage: 1, next: true }] })).toBe(
      ` ${t('hint.cost.next', { who: HEROES.osric.name, n: 1 })}.`,
    );
  });
});
