import { describe, expect, it } from 'vitest';
import { AimSolver } from './aim';

/** View units per px 0.1 at zoom 1: a tile of 1 view unit is 10 px wide (half 5). */
const U0 = 0.1;

/** A 3×3 patch of tile centres around view (cx, cy), spaced 1 unit. */
function patch(a: AimSolver, cx: number, cy: number): void {
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      a.tile(cx + i, cy + j);
      a.span(cx + i - 0.5, cy + j - 0.5);
      a.span(cx + i + 0.5, cy + j + 0.5);
    }
  }
}

const screenOf = (a: AimSolver, vx: number, vy: number) => {
  const u = U0 / a.z;
  return { x: (vx - a.left) / u, y: (a.top - vy) / u };
};

describe('aim zoom solver (tap4)', () => {
  it('zooms to the cap and centres the patch on an empty screen', () => {
    const a = new AimSolver();
    a.begin();
    patch(a, 0, 0);
    expect(a.solve(U0, 1.5, 1.12, 400, 300, 10, 200, 150, 5, 2.5)).toBe(true);
    expect(a.z).toBeCloseTo(1.5, 6);
    const c = screenOf(a, 0, 0);
    expect(c.x).toBeCloseTo(200, 6);
    expect(c.y).toBeCloseTo(150, 6);
  });

  it('keeps every lit tile off a HUD rect', () => {
    const a = new AimSolver();
    a.begin();
    a.clearRects();
    patch(a, 0, 0);
    // A column over the screen's middle third: the patch must sit to one side of it.
    a.rect(150, 0, 100, 300);
    expect(a.solve(U0, 1.5, 1.12, 400, 300, 10, 200, 150, 5, 2.5)).toBe(true);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const p = screenOf(a, i, j);
        expect(p.x < 150 || p.x > 250).toBe(true);
        expect(p.x).toBeGreaterThan(10);
        expect(p.x).toBeLessThan(390);
      }
    }
  });

  it('never leaves a unit or a house half under the HUD: zooms less, or moves it off screen', () => {
    const a = new AimSolver();
    a.begin();
    a.clearRects();
    patch(a, 0, 0);
    // A house 6 units right of the patch; a HUD column at the screen's right edge.
    a.keepOut(6, 0);
    a.rect(330, 0, 70, 300);
    expect(a.solve(U0, 3, 1.12, 400, 300, 10, 200, 150, 5, 2.5)).toBe(true);
    const h = screenOf(a, 6, 0);
    const inside = h.x >= 0 && h.x <= 400 && h.y >= 0 && h.y <= 300;
    expect(inside && h.x > 327).toBe(false);
  });

  it('gives up when the lit tiles cannot be held at any zoom worth having', () => {
    const a = new AimSolver();
    a.begin();
    a.clearRects();
    // Tiles spanning far wider than the screen at the minimum zoom.
    a.tile(-30, 0);
    a.span(-30.5, -0.5);
    a.tile(30, 0);
    a.span(30.5, 0.5);
    expect(a.solve(U0, 1.5, 1.12, 400, 300, 10, 200, 150, 5, 2.5)).toBe(false);
  });

  it('keeps every must-see point on screen and clear of the HUD: zooms less to hold it (aim5)', () => {
    const a = new AimSolver();
    a.begin();
    a.clearRects();
    patch(a, 0, 0);
    // A threat far to the right, and a HUD column at the screen's right edge.
    a.mustSee(20, 0);
    a.rect(330, 0, 70, 300);
    expect(a.solve(U0, 3, 1.12, 400, 300, 10, 200, 150, 5, 2.5)).toBe(true);
    const h = screenOf(a, 20, 0);
    expect(h.x).toBeGreaterThanOrEqual(10);
    expect(h.x).toBeLessThan(327);
    expect(h.y).toBeGreaterThanOrEqual(10);
    expect(h.y).toBeLessThanOrEqual(290);
    // It could have zoomed to 3 on the patch alone; the threat holds it lower.
    expect(a.z).toBeLessThan(1.6);
  });

  it('gives up rather than hide a must-see point', () => {
    const a = new AimSolver();
    a.begin();
    a.clearRects();
    patch(a, 0, 0);
    a.mustSee(40, 0);
    expect(a.solve(U0, 1.5, 1.12, 400, 300, 10, 200, 150, 5, 2.5)).toBe(false);
  });

  it('centres in the gap the HUD leaves, not on the screen (aim5)', () => {
    const a = new AimSolver();
    a.begin();
    a.clearRects();
    patch(a, 0, 0);
    // Portrait-like: a top bar 0..40 and a bottom panel 160..300; the gap is 40..160.
    a.rect(0, 0, 400, 40);
    a.rect(0, 160, 400, 140);
    // The ideal asks for the screen's middle (150), which is under the bottom panel.
    expect(a.solve(U0, 1.5, 1.12, 400, 300, 10, 200, 150, 5, 2.5)).toBe(true);
    const c = screenOf(a, 0, 0);
    expect(Math.abs(c.y - 100)).toBeLessThan(3);
    expect(Math.abs(c.x - 200)).toBeLessThan(3);
  });
});
