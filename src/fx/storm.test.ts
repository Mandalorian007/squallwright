import { describe, expect, it } from 'vitest';
import { layersFor } from './storm';

/** look7: the air tells the truth about the Almanac, and stays cheap (one pooled draw). */
describe('weather in the air', () => {
  const kinds = ['none', 'rain', 'gust', 'frost', 'squall', 'fog', 'calm'] as const;

  it('gives every weather its own air', () => {
    const shapes = (k: (typeof kinds)[number]) => layersFor(k).map((l) => l.shape);
    expect(shapes('rain')).toEqual(['streak']);
    expect(shapes('gust')).toEqual(['streak', 'streak']);
    expect(shapes('frost')[0]).toBe('flake');
    expect(shapes('squall')).toEqual(expect.arrayContaining(['streak', 'dust']));
    expect(shapes('calm')).toEqual(['dust']);
  });

  // calm15 (panel: the board must be a calm diagram): nothing falling marks the tiles. No splash
  // rings or leaves, and every piece is a faint veil (never brighter than mid-value over a tile).
  it('keeps the air off the board surface: no splashes or leaves, low alpha', () => {
    for (const k of kinds) {
      for (const l of layersFor(k)) {
        expect(l.shape, k).not.toBe('splash');
        expect(l.shape, k).not.toBe('leaf');
        expect(l.alpha, `${k} ${l.shape}`).toBeLessThanOrEqual(0.35);
      }
    }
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
