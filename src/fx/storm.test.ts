import { describe, expect, it } from 'vitest';
import { layersFor } from './storm';

/** look7: the air tells the truth about the Almanac, and stays cheap (one pooled draw). */
describe('weather in the air', () => {
  const kinds = ['none', 'rain', 'gust', 'frost', 'squall', 'fog', 'calm'] as const;

  it('gives every weather its own air', () => {
    const shapes = (k: (typeof kinds)[number]) => layersFor(k).map((l) => l.shape);
    expect(shapes('rain')).toEqual(['streak', 'splash']);
    expect(shapes('gust')).toContain('leaf');
    expect(shapes('frost')[0]).toBe('flake');
    expect(shapes('squall')).toEqual(expect.arrayContaining(['streak', 'splash', 'leaf']));
    expect(shapes('calm')).toEqual(['dust']);
  });

  it('keeps the pieces faint and few enough for a phone', () => {
    for (const k of kinds) {
      const layers = layersFor(k);
      const total = layers.reduce((n, l) => n + l.count, 0);
      expect(total, k).toBeLessThanOrEqual(2200);
      for (const l of layers) expect(l.alpha, `${k} ${l.shape}`).toBeLessThanOrEqual(0.95);
      // Rain streaks stay hairlines so units and numbers read through them.
      for (const l of layers)
        if (l.shape === 'streak') expect(l.width ?? l.length, k).toBeLessThanOrEqual(0.03);
    }
  });

  it('squall is the heaviest rain', () => {
    const rain = (k: 'rain' | 'squall') =>
      layersFor(k)
        .filter((l) => l.shape === 'streak')
        .reduce((n, l) => n + l.count, 0);
    expect(rain('squall')).toBeGreaterThan(rain('rain'));
  });
});
