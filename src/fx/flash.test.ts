import { describe, expect, it } from 'vitest';
import { measureFlashes } from '../game/a11y/flash';
import { FLASH_GAP, FLASH_TIME, Flash } from './flash';

const DT = 1 / 60;

/** Run the governor for `seconds`, striking at the given times; the light per frame. */
function trace(strikes: number[], seconds: number, peak = 1): { t: number[]; v: number[] } {
  const f = new Flash();
  const t: number[] = [];
  const v: number[] = [];
  const queue = [...strikes].sort((a, b) => a - b);
  for (let i = 0; i * DT < seconds; i++) {
    const now = i * DT;
    f.update(DT);
    while (queue.length && queue[0]! <= now) {
      queue.shift();
      f.trigger(peak);
    }
    t.push(now);
    v.push(f.value);
  }
  return { t, v };
}

describe('Flash governor (WCAG 2.3.1)', () => {
  it('decays smoothly as (1 - a)², with no flicker', () => {
    const { v } = trace([0], 1);
    expect(v[0]).toBe(1);
    for (let i = 1; i < v.length; i++) expect(v[i]!).toBeLessThanOrEqual(v[i - 1]!);
    const at = Math.round(FLASH_TIME / 2 / DT);
    expect(v[at]!).toBeCloseTo(0.25, 1);
    expect(v[Math.ceil(FLASH_TIME / DT) + 1]).toBe(0);
  });

  it('never starts two flashes inside the gap; strikes there never brighten the light', () => {
    const f = new Flash();
    expect(f.trigger(1)).toBe(true);
    f.update(0.1);
    const before = f.value;
    expect(f.trigger(1)).toBe(false);
    expect(f.value).toBeLessThanOrEqual(before);
    f.update(DT);
    expect(f.value).toBeLessThanOrEqual(before);
    f.update(FLASH_GAP);
    expect(f.trigger(1)).toBe(true);
    expect(f.onsets).toBe(2);
  });

  it('an extension holds the light longer than the first flash alone', () => {
    const one = trace([0], 0.6);
    const two = trace([0, 0.2], 0.6);
    const i = Math.round(0.4 / DT);
    expect(two.v[i]!).toBeGreaterThan(one.v[i]!);
  });

  it('holds to three flashes a second under any storm of strikes', () => {
    for (const every of [0.05, 0.1, 0.17, 0.22, 0.3, 0.34, 0.35, 0.4]) {
      const strikes: number[] = [];
      for (let s = 0; s < 4; s += every) strikes.push(s);
      const { t, v } = trace(strikes, 5);
      const r = measureFlashes(t, v);
      expect(r.maxPerSecond, `strike every ${every}s`).toBeLessThanOrEqual(3);
    }
    // Seeded, irregular strikes.
    let seed = 7;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let run = 0; run < 20; run++) {
      const strikes: number[] = [];
      for (let s = 0; s < 4; s += 0.02 + rnd() * 0.4) strikes.push(s);
      const { t, v } = trace(strikes, 5);
      expect(measureFlashes(t, v).maxPerSecond).toBeLessThanOrEqual(3);
    }
  });

  it('scales the whole envelope (reduced motion)', () => {
    const f = new Flash();
    f.scale = 0.5;
    f.trigger(1);
    expect(f.value).toBe(0.5);
    f.update(0.1);
    expect(f.value).toBeLessThan(0.5);
  });
});
