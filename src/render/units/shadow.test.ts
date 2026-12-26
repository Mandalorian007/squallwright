import { GEOMETRY_FLOATS } from '@thunderclap-engine/engine/geom';
import { describe, expect, it } from 'vitest';
import { SHADOW_ALPHA, shadowBlob } from './index';

describe('ground shadow (units14)', () => {
  const g = shadowBlob();
  const n = g.vertices.length / GEOMETRY_FLOATS;

  it('is a flat disc one tile-unit across, facing up', () => {
    let r = 0;
    for (let v = 0; v < n; v++) {
      const o = v * GEOMETRY_FLOATS;
      expect(g.vertices[o + 1]).toBe(0);
      expect(g.vertices[o + 4]).toBe(1);
      r = Math.max(r, Math.hypot(g.vertices[o]!, g.vertices[o + 2]!));
    }
    expect(r).toBeCloseTo(0.5, 5);
  });

  it('is soft: darkest at the centre, clear at the rim', () => {
    expect(g.vertices[11]).toBeCloseTo(SHADOW_ALPHA, 5);
    for (let v = 0; v < n; v++) {
      const o = v * GEOMETRY_FLOATS;
      const d = Math.hypot(g.vertices[o]!, g.vertices[o + 2]!);
      if (d > 0.499) expect(g.vertices[o + 11]).toBe(0);
      expect(g.vertices[o + 11]!).toBeLessThanOrEqual(SHADOW_ALPHA + 1e-6);
    }
    expect(SHADOW_ALPHA).toBeLessThan(0.7);
  });
});
