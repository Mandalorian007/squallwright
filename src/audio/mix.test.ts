import { describe, expect, it } from 'vitest';
import { AMB_LAYERS, ambienceMix, nextThunderIn, OPEN_CUTOFF } from './mix';

describe('ambience mix', () => {
  it('rain is wetter than calm, squall the loudest storm', () => {
    const rain = ambienceMix('rain');
    const calm = ambienceMix('calm');
    const squall = ambienceMix('squall');
    expect(rain.gains.rain).toBeGreaterThan(calm.gains.rain);
    expect(squall.gains.downpour).toBeGreaterThan(rain.gains.downpour);
    expect(squall.thunderPerMinute).toBeGreaterThan(rain.thunderPerMinute);
    expect(calm.thunderPerMinute).toBe(0);
  });

  it('gust brings the wind, frost the ice, fog muffles', () => {
    expect(ambienceMix('gust').gains.wind).toBeGreaterThan(ambienceMix('rain').gains.wind);
    expect(ambienceMix('frost').gains.frost).toBeGreaterThan(0.5);
    expect(ambienceMix('fog').cutoff).toBeLessThan(OPEN_CUTOFF);
    expect(ambienceMix('rain').cutoff).toBe(OPEN_CUTOFF);
  });

  it('a wide card is never quieter, and gains stay in 0..1', () => {
    for (const k of ['rain', 'gust', 'frost', 'squall', 'fog', 'calm', null] as const) {
      const a = ambienceMix(k);
      const w = ambienceMix(k, true);
      for (const l of AMB_LAYERS) {
        expect(w.gains[l]).toBeGreaterThanOrEqual(a.gains[l]);
        expect(w.gains[l]).toBeLessThanOrEqual(1);
        expect(a.gains[l]).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('distant thunder gaps', () => {
    expect(nextThunderIn(0, 0.5)).toBe(Number.POSITIVE_INFINITY);
    expect(nextThunderIn(6, 0)).toBe(4);
    expect(nextThunderIn(6, 0.9)).toBeGreaterThan(nextThunderIn(6, 0.5));
    expect(Number.isFinite(nextThunderIn(6, 1))).toBe(true);
  });
});
