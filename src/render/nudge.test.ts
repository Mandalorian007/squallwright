import { describe, expect, it } from 'vitest';
import { newUnitView, type UnitView } from './model';
import { NUDGE, nudgeGoal, nudgeX, nudgeZ, stepNudges } from './nudge';

// fix29b (panel23e-a F10): heroes on neighbour tiles step apart on screen, so the one behind
// shows; each step stays inside its own tile.

const unit = (
  id: string,
  x: number,
  y: number,
  side: 'wright' | 'drowned' = 'wright',
): UnitView => {
  const u = newUnitView(id);
  u.x = x;
  u.y = y;
  u.side = side;
  return u;
};
/** Screen-across of a unit's centre (occlusion.ts: u = (X − Z)/√2). */
const across = (u: UnitView) => (u.x + nudgeX(u.nudge) - (u.y + nudgeZ(u.nudge))) / Math.SQRT2;

describe('fix29b: neighbours step apart', () => {
  it('two heroes on orthogonal neighbour tiles move apart along screen-across', () => {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const a = unit('wren', 3, 3);
      const b = unit('hesper', 3 + dx, 3 + dy);
      const us = [a, b];
      const before = Math.abs(across(a) - across(b));
      for (let i = 0; i < 60; i++) stepNudges(us, 1 / 30);
      expect(Math.abs(across(a) - across(b))).toBeCloseTo(before + 2 * NUDGE, 3);
    }
  });

  it('a lone unit, a diagonal pair and a fallen neighbour do not move; a row of three spreads', () => {
    expect(nudgeGoal([unit('w', 2, 2)], 0)).toBe(0);
    expect(nudgeGoal([unit('w', 2, 2), unit('o', 3, 3)], 0)).toBe(0);
    const gone = unit('o', 3, 2);
    gone.gone = true;
    expect(nudgeGoal([unit('w', 2, 2), gone], 0)).toBe(0);
    const row = [unit('a', 0, 6), unit('b', 1, 6), unit('c', 2, 6)];
    expect(nudgeGoal(row, 1)).toBe(0);
    expect(nudgeGoal(row, 0)).toBe(-NUDGE);
    expect(nudgeGoal(row, 2)).toBe(NUDGE);
  });

  it('the step keeps a 0.35-wide body inside its tile', () => {
    expect(Math.abs(nudgeX(NUDGE)) + 0.35).toBeLessThan(0.5);
    expect(Math.abs(nudgeZ(NUDGE)) + 0.35).toBeLessThan(0.5);
  });

  it('the hero behind is covered much less once they step apart', () => {
    const back = unit('hesper', 0, 5);
    const front = unit('wren', 0, 6);
    const us = [back, front];
    // The across extent of a 0.35-wide footprint box.
    const span = (u: UnitView) => {
      const c = across(u);
      return [c - (2 * 0.35) / Math.SQRT2, c + (2 * 0.35) / Math.SQRT2] as const;
    };
    const overlap = () => {
      const [a0, a1] = span(back);
      const [b0, b1] = span(front);
      return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)) / (a1 - a0);
    };
    const was = overlap();
    for (let i = 0; i < 60; i++) stepNudges(us, 1 / 30);
    expect(overlap()).toBeLessThan(was * 0.25);
  });
});
