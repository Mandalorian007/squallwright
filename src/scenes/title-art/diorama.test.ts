import { describe, expect, it } from 'vitest';
import { aspectT, framingFor } from './camera';
import {
  buildTiles,
  MAP,
  SIZE,
  STORM_LANDSCAPE,
  STORM_PORTRAIT,
  stormAt,
  WRIGHTS,
} from './diorama';

describe('title diorama', () => {
  it('is a square map that parses into tiles', () => {
    for (const row of MAP) expect(row.length).toBe(SIZE);
    const d = buildTiles();
    expect(d.tiles.length).toBe(SIZE * SIZE);
    expect(d.tiles.some((t) => t.kind === 'house')).toBe(true);
  });

  it('stands the three wrights on the rise', () => {
    const d = buildTiles();
    expect(WRIGHTS.map((w) => w.id).sort()).toEqual(['hesper', 'osric', 'wren']);
    for (const w of WRIGHTS) expect(d.rise[w.y * SIZE + w.x]).toBe(true);
  });

  it('moves the storm between the portrait and landscape spots', () => {
    const p = { x: 0, z: 0 };
    stormAt(aspectT(390 / 844), p);
    expect(p.x).toBeCloseTo(STORM_PORTRAIT.x);
    expect(p.z).toBeCloseTo(STORM_PORTRAIT.z);
    stormAt(aspectT(844 / 390), p);
    expect(p.x).toBeCloseTo(STORM_LANDSCAPE.x);
    expect(p.z).toBeCloseTo(STORM_LANDSCAPE.z);
  });

  it('keeps the whole coast in a portrait view (flow15: the houses were cut in half)', () => {
    const f = { span: 0, shift: 0, y: 0, maxH: 0 };
    const p = framingFor(390 / 844, f);
    // The island's ends overhang each side by under 4% of the screen, houses and heroes in view.
    expect((p.span - 1) / 2 + Math.abs(p.shift) * p.span).toBeLessThan(0.1);
    expect(framingFor(844 / 390, f).span).toBeLessThanOrEqual(1.15);
  });
});
