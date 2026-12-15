import { describe, expect, it } from 'vitest';
import { linearRgb, PALETTE } from './palette';

describe('palette', () => {
  it('is eleven six-digit hex colours', () => {
    const values = Object.values(PALETTE);
    expect(values).toHaveLength(11);
    for (const v of values) expect(v).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('converts sRGB hex to linear light', () => {
    expect(linearRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(linearRgb('#ffffff')).toEqual({ r: 1, g: 1, b: 1 });
    const sea = linearRgb(PALETTE.deepSea);
    expect(sea.r).toBeCloseTo(0.0037, 4);
    expect(sea.g).toBeCloseTo(0.0091, 4);
    expect(sea.b).toBeCloseTo(0.0097, 4);
  });
});
