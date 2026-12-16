import { describe, expect, it } from 'vitest';
import { effectScale, scaled } from './budget';

describe('effectScale', () => {
  it('is full on a 1280×720 desktop at 1×', () => {
    expect(effectScale({ width: 1280, height: 720, dpr: 1 })).toBe(1);
  });

  it('drops on a phone and caps the pixel ratio at 2', () => {
    const phone2 = effectScale({ width: 844, height: 390, dpr: 2 });
    const phone3 = effectScale({ width: 844, height: 390, dpr: 3 });
    expect(phone2).toBeLessThan(0.5);
    expect(phone3).toBe(phone2);
    expect(effectScale({ width: 667, height: 375, dpr: 2 })).toBeLessThanOrEqual(phone2);
  });

  it('halves for reduced motion but never goes under 0.3', () => {
    const k = effectScale({ width: 1280, height: 720, dpr: 1, reducedMotion: true });
    expect(k).toBe(0.5);
    expect(effectScale({ width: 300, height: 200, dpr: 2, reducedMotion: true })).toBe(0.3);
  });

  it('scales counts with a floor', () => {
    expect(scaled(20, 0.42)).toBe(8);
    expect(scaled(2, 0.3)).toBe(1);
    expect(scaled(10, 0.3, 4)).toBe(4);
  });
});
