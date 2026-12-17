import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { createRules } from '../rules';
import { SITUATIONS, setupOf } from '../rules/situations/fixtures';
import type { BattleState } from '../rules/types';
import { cornerHolds, overhang, sideCorners } from './edge-hint';

const rules = createRules(loadContent());

function battle(): BattleState {
  const sit = SITUATIONS.find((s) => s.id === 1)!;
  return rules.newBattle(setupOf(sit, sit.lines[0]!));
}

describe('edge chevrons (D-031)', () => {
  it('the side corners are the tips of the diamond', () => {
    expect(sideCorners({ width: 8, height: 8 })).toEqual([
      { x: 0, y: 7 },
      { x: 7, y: 0 },
    ]);
  });

  it('a tile counts as off an edge only past a sliver', () => {
    expect(overhang(28, 28, 390)).toBe(0);
    expect(overhang(0, 28, 390)).toBe(-1);
    expect(overhang(390, 28, 390)).toBe(1);
    expect(overhang(24, 28, 390)).toBe(0);
  });

  it('an empty corner holds nothing; a unit or a lit tile there does', () => {
    const b = battle();
    const empty = sideCorners(b).find(
      (c) =>
        b.tiles[c.y * b.width + c.x]?.kind !== 'house' &&
        !b.units.some((u) => u.x === c.x && u.y === c.y),
    )!;
    expect(empty).toBeDefined();
    expect(cornerHolds(b, empty, [])).toBe(false);
    expect(cornerHolds(b, empty, [{ x: empty.x, y: empty.y }])).toBe(true);
    const u = b.units[0]!;
    u.x = empty.x;
    u.y = empty.y;
    expect(cornerHolds(b, empty, [])).toBe(true);
  });

  it('a house there counts only while a Drowned threatens it', () => {
    const b = battle();
    const c = sideCorners(b)[0];
    b.units = b.units.filter((u) => !(u.x === c.x && u.y === c.y));
    b.tiles[c.y * b.width + c.x] = { ...b.tiles[c.y * b.width + c.x]!, kind: 'house' };
    for (const u of b.units) if (u.side === 'drowned') u.intent = null;
    expect(cornerHolds(b, c, [])).toBe(false);
  });
});
