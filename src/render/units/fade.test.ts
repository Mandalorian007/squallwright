import { describe, expect, it } from 'vitest';
import { UNIT_FADE_ALPHA } from '../occlusion';
import { solidShare } from './fade';

describe('solidShare (input12: a ghosted wright drops her dark plate)', () => {
  it('is whole for a solid unit and nothing for a full ghost', () => {
    expect(solidShare(1, UNIT_FADE_ALPHA)).toBe(1);
    expect(solidShare(UNIT_FADE_ALPHA, UNIT_FADE_ALPHA)).toBe(0);
    expect(solidShare(0, UNIT_FADE_ALPHA)).toBe(0);
  });
  it('follows the fade as it eases', () => {
    const mid = (1 + UNIT_FADE_ALPHA) / 2;
    expect(solidShare(mid, UNIT_FADE_ALPHA)).toBeCloseTo(0.5);
    expect(solidShare(Number.NaN, UNIT_FADE_ALPHA)).toBe(1);
  });
});
