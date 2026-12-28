// clarity12: on hero select the board marks the Drowned the ability can hit, with the outcome.

import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { HEROES } from '../content/registry';
import { createRules } from '../rules';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type { Action, GameState } from '../rules/types';
import { touchesFoe } from './battle-model';
import { chipsNameKills, peekLabel, peekTargets, peekTiles, peekWarn } from './peek';

const content = loadContent();
const rules = createRules(content);
const sit1 = SITUATIONS.find((s) => s.id === 1)!;
const best = sit1.lines.find((l) => l.rating === 'best')!;

function start(): GameState {
  return structuredClone({
    version: 1,
    run: null,
    battle: rules.newBattle(setupOf(sit1, best)),
  }) as GameState;
}

describe('peekTargets', () => {
  it("marks the best line's first ability target, and every mark touches a Drowned", () => {
    const g = start();
    const L = rules.legalActions(g);
    const preview = (a: Action) => rules.previewAction(g, a);
    const first = best.actions.find((a) => a.type === 'ability');
    if (first?.type !== 'ability') throw new Error('situation 1 opens with an ability');
    const peek = peekTargets(g, L, first.unit, preview);
    expect(peek.length).toBeGreaterThan(0);
    for (const t of peek) {
      const a = L.find(
        (x) => x.type === 'ability' && x.unit === first.unit && x.x === t.x && x.y === t.y,
      );
      expect(a).toBeDefined();
      // Previews equal results: the mark is the rules' own preview.
      expect(touchesFoe(g, preview(a!).events)).toBe(true);
      expect(peekLabel(t)).toMatch(
        /^(Kills( \d+)?|Kills \+\d|\u2212\d|Freezes|Hits)(, hits house)?$/,
      );
    }
    expect(peek.some((t) => t.x === first.x && t.y === first.y)).toBe(true);
    expect(peekTiles(peek)).toHaveLength(peek.length);
  });

  it('marks nothing outside the player phase or for a hero with no ability left', () => {
    const g = start();
    const preview = (a: Action) => rules.previewAction(g, a);
    expect(peekTargets(g, [], 'wren', preview)).toEqual([]);
    const off = structuredClone(g);
    (off.battle as { phase: string }).phase = 'drowned';
    expect(peekTargets(off, rules.legalActions(g), 'wren', preview)).toEqual([]);
  });
});

describe('peekLabel', () => {
  const base = { x: 0, y: 0, ability: 'bolt' as const, kills: 0, dmg: 0, frozen: 0 };
  it('says what happens in a word or two', () => {
    expect(peekLabel({ ...base, kills: 1 })).toBe('Kills');
    // guide17: a hit that strikes a house says so on its chip.
    expect(peekLabel({ ...base, kills: 1, houses: 1 })).toBe('Kills, hits house');
    expect(peekLabel({ ...base, kills: 2 })).toBe('Kills 2');
    expect(peekLabel({ ...base, dmg: 3 })).toBe('\u22123');
    expect(peekLabel({ ...base, frozen: 1 })).toBe('Freezes');
    expect(peekLabel(base)).toBe('Hits');
  });
});

describe('peek friendly fire (chain18)', () => {
  it('a Bolt chip that shocks Hesper in the river says so; one that does not, says nothing', () => {
    const sit2 = SITUATIONS.find((s) => s.id === 2)!;
    const line = sit2.lines.find((l) => l.rating === 'bad')!;
    const g = rules.newBattle(setupOf(sit2, line));
    const st = { version: 1, run: null, battle: g } as GameState;
    const preview = (a: Action) => rules.previewAction(st, a);
    const peek = peekTargets(st, rules.legalActions(st), 'wren', preview);
    expect(peek.length).toBeGreaterThan(0);
    for (const t of peek) {
      // The warning equals what the bolt really costs the other heroes.
      const a = rules
        .legalActions(st)
        .find((x) => x.type === 'ability' && x.unit === 'wren' && x.x === t.x && x.y === t.y)!;
      const after = rules.applyAction(st, a).state.battle!.units;
      const lost = g.units
        .filter((u) => u.side === 'wright' && u.id !== 'wren')
        .map((u) => ({ id: u.id, n: u.hp - (after.find((v) => v.id === u.id)?.hp ?? 0) }))
        .filter((x) => x.n > 0);
      expect(t.allies ?? [], `${t.x},${t.y}`).toEqual(lost);
    }
    const shock = peek.find((t) => (t.allies ?? []).length > 0);
    expect(shock && peekWarn(shock)).toBe(`${HEROES.hesper.name} \u22121`);
    expect(peekWarn({})).toBe('');
  });
});

describe('depth18: after Act I the chips show damage, not kills', () => {
  const base = { x: 0, y: 0, ability: 'bolt' as const, kills: 0, dmg: 0, frozen: 0 };
  it('Act I and Easy name kills; the cliffs and on do not', () => {
    expect(chipsNameKills({ regionId: 'reedwater', easy: false })).toBe(true);
    expect(chipsNameKills({ regionId: 'gale-cliffs', easy: true })).toBe(true);
    expect(chipsNameKills({ regionId: 'gale-cliffs', easy: false })).toBe(false);
    expect(chipsNameKills({ regionId: 'rime-fens' })).toBe(false);
  });

  it('a sinking hit shows its damage; a drop with none says Falls', () => {
    expect(peekLabel({ ...base, kills: 1, hit: 3 }, false)).toBe('\u22123');
    expect(peekLabel({ ...base, kills: 2, hit: 6 }, false)).toBe('\u22126');
    expect(peekLabel({ ...base, kills: 1, hit: 3, houses: 1 }, false)).toBe('\u22123, hits house');
    expect(peekLabel({ ...base, dmg: 2, hit: 2 }, false)).toBe('\u22122');
    expect(peekLabel({ ...base, kills: 1 }, false)).toBe('Falls');
    expect(peekLabel({ ...base, frozen: 1 }, false)).toBe('Freezes');
    expect(peekLabel(base, false)).toBe('Hits');
  });

  it("situation 1's real chips, read as after Act I, never say Kills", () => {
    const g = start();
    const L = rules.legalActions(g);
    const preview = (a: Action) => rules.previewAction(g, a);
    let sinks = 0;
    for (const unit of ['wren', 'osric', 'hesper']) {
      for (const t of peekTargets(g, L, unit, preview)) {
        const label = peekLabel(t, false);
        expect(label).not.toMatch(/Kills/);
        if (t.kills > 0) {
          sinks++;
          expect(label).toMatch(/^(\u2212\d+|Falls)(, hits house)?$/);
        }
      }
    }
    expect(sinks).toBeGreaterThan(0);
  });
});
