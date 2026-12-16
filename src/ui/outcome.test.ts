import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameEvent, GameState } from '../rules/types';
import { outcomeWords } from './outcome';
import { battleOf } from './testing';

const rules = createRules(loadContent());

describe('outcomeWords', () => {
  it('names every unit an ability preview kills or hurts, and nothing the rules did not', () => {
    let seen = 0;
    for (const sit of SITUATIONS) {
      const state: GameState = { version: 1, run: null, battle: battleOf(sit) };
      const b = state.battle;
      if (!b) continue;
      for (const a of rules.legalActions(state)) {
        if (a.type !== 'ability') continue;
        const p = rules.previewAction(state, a);
        const words = outcomeWords(b, p.events, a.ability === 'draft' ? 'pulls' : 'pushes');
        expect(words.length).toBeGreaterThan(0);
        const kills = p.events.filter((e) => e.type === 'death' && e.side === 'drowned').length;
        expect(words.match(/kills /gi)?.length ?? 0).toBe(kills);
        const touched = p.events.some(
          (e) =>
            (e.type === 'damage' && e.amount > 0) ||
            ['death', 'freeze', 'push', 'pushResisted', 'houseHit', 'eaten'].includes(e.type) ||
            (e.type === 'tile' && e.to === 'ice'),
        );
        expect(words === 'Touches no one').toBe(!touched);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('reads a hit, a kill, a push and a hurt wright', () => {
    const state: GameState = {
      version: 1,
      run: null,
      battle: battleOf(SITUATIONS[0] as (typeof SITUATIONS)[number]),
    };
    const b = state.battle;
    if (!b) throw new Error('no battle');
    const foe = b.units.find((u) => u.side === 'drowned');
    const wren = b.units.find((u) => u.id === 'wren');
    if (!foe || !wren) throw new Error('fixture');
    const at = { x: foe.x, y: foe.y };
    const dmg = (unit: string, amount: number): GameEvent => ({
      type: 'damage',
      unit,
      at,
      source: 'bolt' as never,
      base: amount,
      amount,
      hpBefore: 3,
      hpAfter: 3 - amount,
      mods: [],
    });
    const ev: GameEvent[] = [
      dmg(foe.id, 2),
      { type: 'push', unit: foe.id, from: at, to: at, dir: 'N', cause: 'gust' as never },
      dmg(wren.id, 1),
    ];
    const words = outcomeWords(b, ev);
    expect(words).toMatch(
      /^Hits the \w[\w ]* for 2 · pushes the \w[\w ]* [a-z-]+ · hits Wren for 1$/,
    );
    const killed = outcomeWords(b, [
      dmg(foe.id, 2),
      { type: 'death', unit: foe.id, at, side: 'drowned', def: foe.def },
    ]);
    expect(killed).toMatch(/^Kills the \w[\w ]*$/);
  });
});
