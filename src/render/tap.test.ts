import { describe, expect, it } from 'vitest';
import { diamondDepth, diamondDist, rectDist, SNAP_RADIUS, TapTargets } from './tap';

describe('tap picking math (tap4)', () => {
  it('measures a tap against a tile diamond', () => {
    // A 72 × 36 px tile centred at (100, 100).
    expect(diamondDist(100, 100, 100, 100, 36, 18)).toBe(0);
    expect(diamondDist(130, 102, 100, 100, 36, 18)).toBe(0);
    // Straight out past the right corner: the distance to it.
    expect(diamondDist(146, 100, 100, 100, 36, 18)).toBeCloseTo(10, 6);
    // Straight below the bottom corner.
    expect(diamondDist(100, 125, 100, 100, 36, 18)).toBeCloseTo(7, 6);
    // Off an edge: the perpendicular distance (edge x/36 + y/18 = 1).
    const d = diamondDist(100 + 30, 100 + 15, 100, 100, 36, 18);
    // (2/3 over the edge line) / |(1/36, 1/18)| = 10.73 px.
    expect(d).toBeCloseTo(2 / 3 / Math.hypot(1 / 36, 1 / 18), 6);
    expect(diamondDepth(100, 100, 100, 100, 36, 18)).toBe(0);
    expect(diamondDepth(118, 100, 100, 100, 36, 18)).toBeCloseTo(0.5, 6);
    expect(diamondDepth(136, 100, 100, 100, 36, 18)).toBeCloseTo(1, 6);
  });

  it('measures a tap against a body box', () => {
    expect(rectDist(5, 5, 0, 0, 10, 10)).toBe(0);
    expect(rectDist(13, 14, 0, 0, 10, 10)).toBeCloseTo(5, 6);
    expect(rectDist(-4, 5, 0, 0, 10, 10)).toBe(4);
  });

  it('snaps a near miss to the nearest lit tile within the radius', () => {
    const t = new TapTargets();
    t.diamond(1, 2, 100, 100, 36, 18);
    t.diamond(2, 2, 172, 100, 36, 18);
    // 15 px below the first tile's bottom corner.
    expect(t.best(100, 133, SNAP_RADIUS)).toBe(0);
    expect(t.dist).toBeCloseTo(15, 6);
    // Nearer the second.
    expect(t.best(160, 125, SNAP_RADIUS)).toBe(1);
    // Too far from both.
    expect(t.best(100, 160, SNAP_RADIUS)).toBe(-1);
  });

  it('a tap on a unit body picks it, and a direct hit beats a near miss', () => {
    const t = new TapTargets();
    t.diamond(9, 2, 100, 100, 36, 18);
    // A wright standing on the tile behind: her body rises from y 80 to y 20.
    t.rect(-1, 1, 160, 20, 180, 80);
    expect(t.best(170, 30, SNAP_RADIUS)).toBe(1);
    expect(t.dist).toBe(0);
    // Deep in a bare tile only a hit counts: the body still does, the tile 10 px off does not.
    expect(t.best(170, 30, SNAP_RADIUS, false)).toBe(1);
    expect(t.best(100, 128, SNAP_RADIUS, false)).toBe(-1);
    expect(t.best(100, 128, SNAP_RADIUS, true)).toBe(0);
  });

  it('under the finger, the higher priority wins (a lit tile over a body in front of it)', () => {
    const t = new TapTargets();
    t.rect(-1, 1, 90, 60, 110, 110);
    t.diamond(5, 2, 100, 100, 36, 18);
    expect(t.best(100, 100, SNAP_RADIUS)).toBe(1);
    // Equal priority: the first added.
    const u = new TapTargets();
    u.rect(-1, 1, 0, 0, 10, 10);
    u.rect(-2, 1, 0, 0, 10, 10);
    expect(u.best(5, 5, SNAP_RADIUS)).toBe(0);
  });

  it('holds no more than its capacity', () => {
    const t = new TapTargets(2);
    t.rect(1, 0, 0, 0, 1, 1);
    t.rect(2, 0, 0, 0, 1, 1);
    t.rect(3, 0, 0, 0, 1, 1);
    expect(t.n).toBe(2);
  });
});
