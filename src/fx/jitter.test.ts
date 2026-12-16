import { describe, expect, it } from 'vitest';
import { Jitter } from './jitter';

describe('Jitter', () => {
  it('repeats for a seed and stays in range', () => {
    const a = new Jitter(7);
    const b = new Jitter(7);
    for (let i = 0; i < 1000; i++) {
      const v = a.next();
      expect(v).toBe(b.next());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('treats seed 0 as 1 and reseeds', () => {
    const a = new Jitter(0);
    const b = new Jitter(1);
    expect(a.next()).toBe(b.next());
    a.reseed(9);
    const c = new Jitter(9);
    expect(a.range(2, 3)).toBe(c.range(2, 3));
  });
});
