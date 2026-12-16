import { describe, expect, it } from 'vitest';
import { measureFlashes } from './flash';

/** A trace sampled at 60 Hz for `secs` seconds. */
function trace(secs: number, f: (t: number) => number): [number[], number[]] {
  const t: number[] = [];
  const l: number[] = [];
  for (let i = 0; i <= secs * 60; i++) {
    t.push(i / 60);
    l.push(f(i / 60));
  }
  return [t, l];
}

describe('measureFlashes (WCAG 2.3.1)', () => {
  it('finds no flash in a steady or slowly drifting picture', () => {
    expect(measureFlashes(...trace(2, () => 0.2)).maxPerSecond).toBe(0);
    expect(measureFlashes(...trace(2, (t) => 0.2 + 0.04 * Math.sin(t * 30))).transitions).toBe(0);
  });

  it('counts a square wave: 2 Hz passes, 5 Hz fails', () => {
    const sq = (hz: number) => (t: number) => (Math.floor(t * hz * 2) % 2 ? 0.5 : 0.05);
    const slow = measureFlashes(...trace(3, sq(2)));
    expect(slow.maxPerSecond).toBeLessThanOrEqual(2);
    expect(slow.passes).toBe(true);
    const fast = measureFlashes(...trace(3, sq(5)));
    expect(fast.maxPerSecond).toBeGreaterThanOrEqual(4);
    expect(fast.passes).toBe(false);
  });

  it('ignores swings that stay above 0.8 (both states bright)', () => {
    const sq = (t: number) => (Math.floor(t * 20) % 2 ? 0.95 : 0.82);
    expect(measureFlashes(...trace(2, sq)).transitions).toBe(0);
  });

  it('counts one bolt-like spike as one flash', () => {
    const spike = (t: number) => (t > 0.5 && t < 0.6 ? 0.4 : 0.05);
    const r = measureFlashes(...trace(2, spike));
    expect(r.transitions).toBe(2);
    expect(r.maxPerSecond).toBe(1);
  });
});
