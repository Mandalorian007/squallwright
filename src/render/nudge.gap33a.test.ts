// gap33a: Osric stood flush against a raker beside him, and three or four units packed into a
// corner or a block only partly stepped apart, so bodies and plates touched. Side-by-side
// neighbours now pull twice as hard as one in front or behind, and a unit left short of its full
// step draws smaller still. Measured on the render's stand-in boxes (render/index.ts), seen by
// its fixed camera (yaw 45°).
import { describe, expect, it } from 'vitest';
import { newUnitView, type UnitView } from './model';
import { CROWD_SHRINK, crowdScale, NUDGE, nudgeX, nudgeZ, PACK_SHRINK, stepNudges } from './nudge';

type Side = 'wright' | 'drowned';
/** The stand-in boxes' half-widths, in tiles (a hero, a raker). */
const R = { wright: 0.3, drowned: 0.42 } as const;
/** The least clear space between two side-by-side silhouettes, in tiles (3 px on a 390 phone). */
const GAP = 0.07;

const unit = (id: string, x: number, y: number, side: Side = 'wright'): UnitView => {
  const u = newUnitView(id);
  u.x = x;
  u.y = y;
  u.side = side;
  return u;
};
const settle = (us: UnitView[], solid?: (x: number, y: number) => boolean): UnitView[] => {
  for (let i = 0; i < 120; i++) stepNudges(us, 1 / 30, solid);
  return us;
};
const across = (u: UnitView) => (u.x + nudgeX(u.nudge) - (u.y + nudgeZ(u.nudge))) / Math.SQRT2;
const half = (u: UnitView) =>
  R[u.side === 'wright' ? 'wright' : 'drowned'] * crowdScale(u) * Math.SQRT2;
/** Clear space across the screen between two silhouettes (negative: they overlap). */
const gap = (a: UnitView, b: UnitView) => Math.abs(across(a) - across(b)) - half(a) - half(b);
const beside = (a: UnitView, b: UnitView) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
/** Every side-by-side pair in the group, with its clear space. */
function gaps(us: UnitView[]): { pair: string; gap: number }[] {
  const out: { pair: string; gap: number }[] = [];
  for (let i = 0; i < us.length; i++) {
    for (let j = i + 1; j < us.length; j++) {
      if (beside(us[i]!, us[j]!))
        out.push({ pair: `${us[i]!.id}-${us[j]!.id}`, gap: gap(us[i]!, us[j]!) });
    }
  }
  return out;
}
/** Each unit still stands on its own tile, well inside it. */
function onOwnTiles(us: UnitView[]): void {
  for (const u of us) {
    expect(Math.abs(u.nudge), u.id).toBeLessThanOrEqual(NUDGE + 1e-9);
    expect(Math.round(u.x + nudgeX(u.nudge)), u.id).toBe(u.x);
    expect(Math.round(u.y + nudgeZ(u.nudge)), u.id).toBe(u.y);
    expect(Math.abs(nudgeX(u.nudge)), u.id).toBeLessThan(0.15);
    expect(Math.abs(nudgeZ(u.nudge)), u.id).toBeLessThan(0.15);
  }
}

describe('gap33a: a side-by-side pair reads as two bodies', () => {
  it('Osric and a raker, whichever side the raker stands on', () => {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const us = settle([unit('osric', 3, 3), unit('raker', 3 + dx, 3 + dy, 'drowned')]);
      expect(gap(us[0]!, us[1]!), `${dx},${dy}`).toBeGreaterThan(0.15);
      onOwnTiles(us);
      // A pair alone keeps the plain company size: only a packed group draws smaller.
      for (const u of us) expect(crowdScale(u)).toBeCloseTo(1 - CROWD_SHRINK, 3);
    }
  });

  it('two heroes, and two rakers, side by side', () => {
    const heroes = settle([unit('wren', 2, 5), unit('hesper', 3, 5)]);
    expect(gap(heroes[0]!, heroes[1]!)).toBeGreaterThan(0.3);
    const rakers = settle([unit('r1', 2, 5, 'drowned'), unit('r2', 2, 6, 'drowned')]);
    expect(gap(rakers[0]!, rakers[1]!)).toBeGreaterThan(0.04);
  });
});

describe('gap33a: three or more packed together read as separate bodies', () => {
  /** The four corners (an L of three), with a raker at the corner or at an end. */
  const corners: [string, number, number, Side][][] = [];
  for (const [ax, ay, bx, by] of [
    [1, 0, 0, 1],
    [1, 0, 0, -1],
    [-1, 0, 0, 1],
    [-1, 0, 0, -1],
  ] as const) {
    corners.push([
      ['osric', 3, 3, 'wright'],
      ['raker', 3 + ax, 3 + ay, 'drowned'],
      ['wren', 3 + bx, 3 + by, 'wright'],
    ]);
    corners.push([
      ['raker', 3, 3, 'drowned'],
      ['osric', 3 + ax, 3 + ay, 'wright'],
      ['wren', 3 + bx, 3 + by, 'wright'],
    ]);
  }

  it('a corner of three: a clear gap between every side-by-side pair, each on its own tile', () => {
    for (const c of corners) {
      const us = settle(c.map(([id, x, y, side]) => unit(id, x, y, side)));
      const tag = c.map(([id, x, y]) => `${id}@${x},${y}`).join(' ');
      for (const g of gaps(us)) expect(g.gap, `${tag}: ${g.pair}`).toBeGreaterThan(GAP);
      onOwnTiles(us);
    }
  });

  it('a row of three and a block of four', () => {
    const row = settle([unit('osric', 2, 2), unit('raker', 3, 2, 'drowned'), unit('wren', 4, 2)]);
    for (const g of gaps(row)) expect(g.gap, g.pair).toBeGreaterThan(GAP);
    onOwnTiles(row);
    const block = settle([
      unit('osric', 2, 2),
      unit('raker', 3, 2, 'drowned'),
      unit('wren', 2, 3),
      unit('hesper', 3, 3),
    ]);
    expect(gaps(block)).toHaveLength(4);
    for (const g of gaps(block)) expect(g.gap, g.pair).toBeGreaterThan(GAP);
    onOwnTiles(block);
  });

  it('the packed ones draw smaller than a pair, by a set step and no more', () => {
    const us = settle([unit('osric', 3, 3), unit('raker', 4, 3, 'drowned'), unit('wren', 3, 4)]);
    for (const u of us) {
      expect(crowdScale(u), u.id).toBeLessThan(1 - CROWD_SHRINK - 0.01);
      expect(crowdScale(u), u.id).toBeGreaterThanOrEqual(1 - CROWD_SHRINK - PACK_SHRINK - 1e-9);
    }
    // Still most of a full-size body: nobody shrinks out of reading as a hero.
    expect(1 - CROWD_SHRINK - PACK_SHRINK).toBeGreaterThanOrEqual(0.8);
  });

  it('one straight in front of a packed-in unit draws at its size, not larger', () => {
    // Wren stands in front of Osric, who is packed between a raker and her.
    const us = settle([unit('osric', 2, 2), unit('raker', 3, 2, 'drowned'), unit('wren', 3, 3)]);
    expect(crowdScale(us[2]!)).toBeCloseTo(crowdScale(us[0]!), 6);
  });

  it('a unit walled in by a house on one side and a raker on the other shrinks to clear both', () => {
    const solid = (x: number, y: number) => x === 1 && y === 3;
    const us = settle([unit('osric', 2, 3), unit('raker', 3, 3, 'drowned')], solid);
    expect(crowdScale(us[0]!)).toBeLessThan(1 - CROWD_SHRINK - 0.01);
    expect(gap(us[0]!, us[1]!)).toBeGreaterThan(GAP);
    onOwnTiles(us);
  });

  it('once the crowd leaves, the last one eases back to full size and its own centre', () => {
    const us = settle([unit('osric', 3, 3), unit('raker', 4, 3, 'drowned'), unit('wren', 3, 4)]);
    us[1]!.gone = true;
    us[2]!.gone = true;
    settle(us);
    expect(us[0]!.nudge).toBeCloseTo(0, 3);
    expect(crowdScale(us[0]!)).toBeCloseTo(1, 3);
  });
});
