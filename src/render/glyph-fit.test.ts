import { describe, expect, it } from 'vitest';
import { fitGlyph } from './glyph-fit';

const AREA = { x: 0, y: 0, width: 844, height: 390 };
const out = { dx: 0, dy: 0 };

describe('fitGlyph (glyph9, critic8: a damage glyph cut off at the top edge)', () => {
  it('leaves a glyph that fits alone', () => {
    fitGlyph(400, 200, 20, 16, AREA, null, out);
    expect(out).toEqual({ dx: 0, dy: 0 });
  });

  it('pulls a glyph over the top or side edge back inside', () => {
    fitGlyph(400, 5, 20, 16, AREA, null, out);
    expect(out.dy).toBe(11);
    expect(out.dx).toBe(0);
    fitGlyph(835, 200, 20, 16, AREA, null, out);
    expect(out.dx).toBe(-11);
  });

  it('steps clear of a HUD rect by the shortest way that stays on screen', () => {
    // The readout across the top left: the glyph under its bottom edge goes down.
    const readout = { x: 0, y: 0, width: 310, height: 48 };
    fitGlyph(200, 40, 20, 16, AREA, [readout], out);
    expect(out.dx).toBe(0);
    expect(40 + out.dy - 16).toBeGreaterThanOrEqual(48);
    // Near its right edge: a step right is shorter.
    fitGlyph(305, 30, 20, 16, AREA, [readout], out);
    expect(305 + out.dx - 20).toBeGreaterThanOrEqual(310);
    expect(out.dy).toBe(0);
  });

  it('clears two rects that touch', () => {
    const a = { x: 0, y: 0, width: 310, height: 48 };
    const b = { x: 0, y: 48, width: 125, height: 120 };
    fitGlyph(100, 40, 20, 16, AREA, [a, b], out);
    const l = 100 + out.dx - 20;
    const t = 40 + out.dy - 16;
    for (const k of [a, b]) {
      const clear = l + 40 <= k.x || l >= k.x + k.width || t + 32 <= k.y || t >= k.y + k.height;
      expect(clear).toBe(true);
    }
  });
});
