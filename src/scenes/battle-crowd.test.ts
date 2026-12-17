import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type { Coord, GameState } from '../rules/types';
import { crowdedOf, highlightOf, stackedPair } from './battle-model';

const rules = createRules(loadContent());
const sit1 = SITUATIONS.find((s) => s.id === 1)!;

/** Situation 1's board in its deploy phase, with the three wrights put where a test says. */
function deployState(at: Record<'wren' | 'osric' | 'hesper', Coord>): GameState {
  const battle = rules.newBattle(setupOf(sit1, sit1.lines[0]!));
  battle.phase = 'deploy';
  for (const u of battle.units) {
    const p = (at as Record<string, Coord>)[u.id];
    if (p) {
      u.x = p.x;
      u.y = p.y;
    }
  }
  return { version: 1, run: null, battle };
}

describe('deploy tiles that stack two wrights (polish1)', () => {
  it('a tile straight behind or in front of another wright is crowded; beside it is not', () => {
    const s = deployState({ wren: { x: 0, y: 0 }, osric: { x: 0, y: 6 }, hesper: { x: 5, y: 0 } });
    const reach = [
      { x: 1, y: 7 },
      { x: 1, y: 6 },
      { x: 3, y: 3 },
    ];
    expect(crowdedOf(s, 'wren', reach)).toEqual([{ x: 1, y: 7 }]);
  });

  it('placing onto a wright swaps them, and judges both new spots', () => {
    // Onto Osric's tile: Wren goes to (0,6), Osric to (0,0); nothing lines up.
    const apart = deployState({
      wren: { x: 0, y: 0 },
      osric: { x: 0, y: 6 },
      hesper: { x: 5, y: 0 },
    });
    expect(crowdedOf(apart, 'wren', [{ x: 0, y: 6 }])).toEqual([]);
    // With Hesper at (1,1), the swap puts Osric at (0,0), straight behind her.
    const behind = deployState({
      wren: { x: 0, y: 0 },
      osric: { x: 0, y: 6 },
      hesper: { x: 1, y: 1 },
    });
    expect(crowdedOf(behind, 'wren', [{ x: 0, y: 6 }])).toEqual([{ x: 0, y: 6 }]);
  });

  it('the selection carries the crowded tiles in deploy only; stackedPair names a stack', () => {
    const s = deployState({ wren: { x: 0, y: 6 }, osric: { x: 1, y: 7 }, hesper: { x: 5, y: 0 } });
    expect(
      stackedPair(s)
        ?.map((u) => u.id)
        .sort(),
    ).toEqual(['osric', 'wren']);
    s.battle!.deploy = [
      { x: 1, y: 7 },
      { x: 3, y: 3 },
    ];
    const legal = rules.legalActions(s);
    const h = highlightOf(legal, { unit: 'hesper', ability: null, armed: null }, s);
    expect(h?.reach).toContainEqual({ x: 1, y: 7 });
    // Onto Osric's tile, Hesper would stand straight in front of Wren.
    expect((h as { crowded?: Coord[] }).crowded).toEqual([{ x: 1, y: 7 }]);
    s.battle!.phase = 'player';
    const p = highlightOf(rules.legalActions(s), { unit: 'hesper', ability: null, armed: null }, s);
    expect((p as { crowded?: Coord[] }).crowded).toBeUndefined();
    const apart = deployState({
      wren: { x: 0, y: 0 },
      osric: { x: 0, y: 6 },
      hesper: { x: 5, y: 0 },
    });
    expect(stackedPair(apart)).toBeNull();
  });
});

describe('the crowded tiles follow the shown pitch (D-031)', () => {
  it("portrait's 62° pitch dims nothing a landscape board would dim for one row behind", () => {
    const s = deployState({ wren: { x: 0, y: 0 }, osric: { x: 0, y: 6 }, hesper: { x: 5, y: 0 } });
    const reach = [{ x: 1, y: 7 }];
    expect(crowdedOf(s, 'wren', reach, Math.PI / 6)).toEqual([{ x: 1, y: 7 }]);
    expect(crowdedOf(s, 'wren', reach, (62 * Math.PI) / 180)).toEqual([]);
    const stacked = deployState({
      wren: { x: 1, y: 7 },
      osric: { x: 0, y: 6 },
      hesper: { x: 5, y: 0 },
    });
    expect(stackedPair(stacked, Math.PI / 6)).not.toBeNull();
    expect(stackedPair(stacked, (62 * Math.PI) / 180)).toBeNull();
  });
});
