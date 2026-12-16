import { describe, expect, it } from 'vitest';
import { contrast, cvdFilterMatrix, deltaE, luminance, over, simulate } from './colour';

describe('a11y colour maths', () => {
  it('matches WCAG luminance and contrast', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1, 6);
    expect(luminance('#000000')).toBe(0);
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 6);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });

  it('lays alpha over a ground', () => {
    expect(over('rgba(255, 255, 255, 0.5)', '#000000')).toBe('#808080');
    expect(over('#123456', '#ffffff')).toBe('#123456');
  });

  it('simulates dichromacy: greys stay grey, red and green merge for protans and deutans', () => {
    for (const cvd of ['protanopia', 'deuteranopia', 'tritanopia'] as const) {
      expect(deltaE(simulate('#808080', cvd), '#808080')).toBeLessThan(1.5);
      expect(deltaE(simulate('#ffffff', cvd), '#ffffff')).toBeLessThan(1.5);
    }
    // Pure red vs a matched olive: far apart in normal vision, close for a deutan.
    expect(deltaE('#d0a000', '#e07000')).toBeGreaterThan(15);
    expect(
      deltaE(simulate('#d0a000', 'deuteranopia'), simulate('#e07000', 'deuteranopia')),
    ).toBeLessThan(deltaE('#d0a000', '#e07000'));
  });

  it('builds a 20-value SVG colour matrix', () => {
    expect(cvdFilterMatrix('protanopia').split(' ')).toHaveLength(20);
  });
});
