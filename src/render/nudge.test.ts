import { describe, expect, it } from 'vitest';
import { newUnitView, type UnitView } from './model';
import { CROWD_SHRINK, crowdScale, NUDGE, nudgeGoal, nudgeX, nudgeZ, stepNudges } from './nudge';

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

  it('a lone unit, a pair two tiles apart and a fallen neighbour do not move; a row of three spreads', () => {
    expect(nudgeGoal([unit('w', 2, 2)], 0)).toBe(0);
    expect(nudgeGoal([unit('w', 2, 2), unit('o', 4, 4)], 0)).toBe(0);
    // A column apart in one screen row: room enough, nobody moves.
    expect(nudgeGoal([unit('w', 2, 2), unit('o', 3, 1)], 0)).toBe(0);
    const gone = unit('o', 3, 2);
    gone.gone = true;
    expect(nudgeGoal([unit('w', 2, 2), gone], 0)).toBe(0);
    const row = [unit('a', 0, 6), unit('b', 1, 6), unit('c', 2, 6)];
    expect(nudgeGoal(row, 1)).toBe(0);
    expect(nudgeGoal(row, 0)).toBeCloseTo(-NUDGE, 9);
    expect(nudgeGoal(row, 2)).toBeCloseTo(NUDGE, 9);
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

describe('hero30: every neighbour counts, props too, and a crowd spreads evenly', () => {
  const settle = (us: UnitView[], solid?: (x: number, y: number) => boolean) => {
    for (let i = 0; i < 90; i++) stepNudges(us, 1 / 30, solid);
  };

  it('a hero steps apart from a Drowned as from a hero', () => {
    const us = [unit('wren', 3, 3), unit('d1', 4, 3, 'drowned')];
    const before = Math.abs(across(us[0]!) - across(us[1]!));
    settle(us);
    expect(Math.abs(across(us[0]!) - across(us[1]!))).toBeCloseTo(before + 2 * NUDGE, 3);
  });

  it('a unit beside a house, a rock or a hill steps off it, whichever side it is on', () => {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const u = unit('hesper', 3, 3);
      const prop = { x: 3 + dx, y: 3 + dy };
      const solid = (x: number, y: number) => x === prop.x && y === prop.y;
      const propAcross = (prop.x - prop.y) / Math.SQRT2;
      const before = Math.abs(across(u) - propAcross);
      settle([u], solid);
      expect(Math.abs(across(u) - propAcross)).toBeCloseTo(before + NUDGE, 3);
    }
  });

  it('a prop diagonal to a unit, or two tiles off, moves nobody', () => {
    const solid = (x: number, y: number) => (x === 4 && y === 4) || (x === 3 && y === 5);
    expect(nudgeGoal([unit('w', 3, 3)], 0, solid)).toBe(0);
  });

  it('a row of four ends up evenly spaced, wider than their tiles, each on its own tile', () => {
    const row = [unit('a', 1, 5), unit('b', 2, 5), unit('c', 3, 5), unit('d', 4, 5)];
    settle(row);
    const gaps = [0, 1, 2].map((i) => across(row[i + 1]!) - across(row[i]!));
    for (const g of gaps) {
      expect(g).toBeCloseTo(gaps[0]!, 2);
      expect(g).toBeGreaterThan(Math.SQRT1_2 + 0.1);
    }
    for (const u of row) expect(Math.abs(u.nudge)).toBeLessThanOrEqual(NUDGE + 1e-6);
  });

  it('between a hero and a house the unit stays centred, and the hero still steps away', () => {
    // Osric (1,5), Hesper (2,5), a house at (3,5): Hesper is boxed in, Osric gives her room.
    const us = [unit('osric', 1, 5), unit('hesper', 2, 5)];
    const solid = (x: number, y: number) => x === 3 && y === 5;
    settle(us, solid);
    expect(Math.abs(us[1]!.nudge)).toBeLessThan(NUDGE);
    expect(across(us[1]!) - across(us[0]!)).toBeGreaterThan(Math.SQRT1_2 + NUDGE - 1e-6);
  });

  it('the goal depends only on where things stand (no drift between calls)', () => {
    const us = [unit('a', 2, 2), unit('b', 3, 2), unit('c', 3, 3)];
    const first = us.map((_, i) => nudgeGoal(us, i));
    settle(us);
    expect(us.map((_, i) => nudgeGoal(us, i))).toEqual(first);
  });
});

describe('hero30: a unit in company draws a little smaller, alone at full size', () => {
  it('eases the shrink in beside a neighbour or a house, and out again when it leaves', () => {
    const a = unit('wren', 3, 3);
    const b = unit('hesper', 4, 3);
    const lone = unit('osric', 0, 7);
    const us = [a, b, lone];
    expect(crowdScale(a)).toBe(1);
    stepNudges(us, 1 / 60);
    // Eased, never a pop.
    expect(crowdScale(a)).toBeLessThan(1);
    expect(crowdScale(a)).toBeGreaterThan(1 - CROWD_SHRINK);
    for (let i = 0; i < 90; i++) stepNudges(us, 1 / 30);
    expect(crowdScale(a)).toBeCloseTo(1 - CROWD_SHRINK, 3);
    expect(crowdScale(b)).toBeCloseTo(1 - CROWD_SHRINK, 3);
    expect(crowdScale(lone)).toBe(1);
    b.x = 7;
    for (let i = 0; i < 90; i++) stepNudges(us, 1 / 30);
    expect(crowdScale(a)).toBeCloseTo(1, 3);
    // Beside a house alone: the same.
    const solid = (x: number, y: number) => x === 1 && y === 7;
    for (let i = 0; i < 90; i++) stepNudges(us, 1 / 30, solid);
    expect(crowdScale(lone)).toBeCloseTo(1 - CROWD_SHRINK, 3);
  });
});

// daily31 (panel23g-b #2: "sprites still stack on the dailies"): the solver knew orthogonal
// neighbours only. One straight in front of another (a diagonal on the board, one column on
// screen) did not step at all, and two in one screen row were pushed into each other.
describe('daily31: diagonal neighbours', () => {
  const settle = (us: UnitView[], solid?: (x: number, y: number) => boolean) => {
    for (let i = 0; i < 80; i++) stepNudges(us, 1 / 20, solid);
  };

  it('one straight in front of the other: the front steps right, the one behind left', () => {
    const back = unit('wren', 3, 3);
    const front = unit('hesper', 4, 4);
    settle([back, front]);
    expect(front.nudge).toBeCloseTo(NUDGE, 6);
    expect(back.nudge).toBeCloseTo(-NUDGE, 6);
    expect(across(front) - across(back)).toBeCloseTo(2 * NUDGE, 6);
    // In company, so both draw a little smaller.
    expect(crowdScale(front)).toBeCloseTo(1 - CROWD_SHRINK, 6);
  });

  it('they step the way they already lean: a neighbour on the front one’s right sends it left', () => {
    const back = unit('wren', 3, 3);
    const front = unit('hesper', 4, 4);
    // On the front hero's right on screen (x + 1): she leans left for it.
    const side = unit('d1', 5, 4, 'drowned');
    settle([back, front, side]);
    expect(front.nudge).toBeLessThan(0);
    expect(back.nudge).toBeGreaterThan(front.nudge);
    expect(across(back) - across(front)).toBeGreaterThan(NUDGE);
  });

  it('two in one screen row are never pushed more than half a step closer', () => {
    // Hesper with a house on her left, a beetle a column to her right with a hero on its right:
    // both were pushed inward a full step (the beetle sat on her base).
    const hesper = unit('hesper', 3, 4);
    const beetle = unit('d1', 4, 3, 'drowned');
    const wren = unit('wren', 5, 3);
    const us = [hesper, beetle, wren];
    const house = (x: number, y: number) => x === 2 && y === 4;
    settle(us, house);
    const closed = hesper.nudge - beetle.nudge;
    expect(closed).toBeLessThanOrEqual(NUDGE / 2 + 1e-6);
    expect(across(beetle) - across(hesper)).toBeGreaterThanOrEqual(Math.SQRT2 - NUDGE / 2 - 1e-6);
    // Before: a full step each.
    expect(closed).toBeLessThan(2 * NUDGE - 0.1);
  });

  it('no unit leaves its tile, whatever stands around it', () => {
    const us: UnitView[] = [];
    for (let y = 2; y <= 4; y++) for (let x = 2; x <= 4; x++) us.push(unit(`u${x}${y}`, x, y));
    settle(us);
    for (const u of us) expect(Math.abs(u.nudge)).toBeLessThanOrEqual(NUDGE + 1e-9);
  });
});
