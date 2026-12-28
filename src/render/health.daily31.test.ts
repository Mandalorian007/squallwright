// daily31 (panel23g-b #2: "Hesper stands directly in front of Wren. Her pip plate sits on Wren's
// body"): a plate steps off the bodies of the units behind it.
import { describe, expect, it } from 'vitest';
import { PLATE_COVER, plateCover, plateDodge, plateSize, plateStep } from './health';

// A hero's body on screen: 26 wide, 46 tall. Its plate sits 6 px over its head.
const W = 26;
const H = 46;
/** x, y, w, h of a body whose head's top centre is at (x, y). */
const body = (x: number, y: number, w = W, h = H): number[] => [x - w / 2, y, w, h];
const [PW, PH] = plateSize(3);

describe('plateCover', () => {
  it('is the share of the body under the plate', () => {
    // A plate 20 × 10 with its bottom centre at (50, 30), a body 40 × 40 from (40, 20).
    expect(plateCover(50, 30, 20, 10, 40, 80, 20, 60)).toBeCloseTo((20 * 10) / 1600, 9);
    expect(plateCover(50, 30, 20, 10, 60, 100, 20, 60)).toBe(0);
    expect(plateCover(50, 19, 20, 10, 40, 80, 20, 60)).toBe(0);
    expect(plateCover(50, 30, 20, 10, 40, 40, 20, 60)).toBe(0);
  });
});

describe('plateDodge', () => {
  it('stays for a sliver, steps to its own side for more, never past half its width', () => {
    // Just clipping a body's corner.
    expect(plateDodge(100, 100, 30, 16, 112, 140, 95, 140)).toBe(0);
    // Its head a little right of the body behind: it steps right until clear.
    expect(plateDodge(104, 100, 30, 16, 80, 100, 80, 126)).toBeCloseTo(100 + 2 - 89, 9);
    // A little left: left.
    expect(plateDodge(96, 100, 30, 16, 100, 120, 80, 126)).toBeCloseTo(100 - 2 - 111, 9);
    // Straight behind: right, and only half its width (its caret stays on its head).
    expect(plateDodge(100, 100, 30, 16, 87, 113, 80, 126)).toBe(15);
  });
});

describe('plateStep', () => {
  it('no body near: it stays', () => {
    expect(plateStep(100, 100, PW, PH, [...body(100, 106), ...body(300, 80)], 0)).toBe(0);
  });

  it('the hero in front steps her plate off the hero behind (they stand 11 px apart)', () => {
    // Hesper in front and to the right; Wren a row behind: her body runs down past the plate.
    const hesper = body(111, 106);
    const wren = body(100, 68);
    const bodies = [...hesper, ...wren];
    const before = plateCover(111, 100, PW, PH, 87, 113, 68, 68 + H);
    expect(before).toBeGreaterThan(0.2);
    const dx = plateStep(111, 100, PW, PH, bodies, 0);
    expect(dx).toBeGreaterThan(0);
    expect(dx).toBeLessThanOrEqual(PW / 2);
    expect(plateCover(111 + dx, 100, PW, PH, 87, 113, 68, 68 + H)).toBeLessThanOrEqual(PLATE_COVER);
    // Her own body never counts.
    expect(plateStep(111, 100, PW, PH, hesper, 0)).toBe(0);
  });

  it('never steps onto a third unit: it goes the other way round, or stays', () => {
    // A hero behind, and another just to the right where the plate would land.
    const self = body(104, 106);
    const behind = body(100, 68);
    const right = body(104 + 16, 70);
    const dx = plateStep(104, 100, PW, PH, [...self, ...behind, ...right], 0);
    expect(dx).toBeLessThan(0);
    const worst = (d: number) =>
      Math.max(
        plateCover(104 + d, 100, PW, PH, behind[0]!, behind[0]! + W, 68, 68 + H),
        plateCover(104 + d, 100, PW, PH, right[0]!, right[0]! + W, 70, 70 + H),
      );
    expect(worst(dx)).toBeLessThan(worst(0));
    expect(worst(dx)).toBeLessThan(worst(PW / 2));
    // Boxed in on both sides: wherever it ends, it is no worse than staying.
    const left = body(104 - 16, 70);
    const all = [...self, ...behind, ...right, ...left];
    const d2 = plateStep(104, 100, PW, PH, all, 0);
    expect(Math.abs(d2)).toBeLessThanOrEqual(PW / 2);
    const worst3 = (d: number) =>
      Math.max(worst(d), plateCover(104 + d, 100, PW, PH, left[0]!, left[0]! + W, 70, 70 + H));
    expect(worst3(d2)).toBeLessThanOrEqual(worst3(0));
  });

  it('a missing unit (w 0) is skipped', () => {
    expect(plateStep(100, 100, PW, PH, [...body(100, 106), 0, 0, 0, 0], 0)).toBe(0);
  });
});
