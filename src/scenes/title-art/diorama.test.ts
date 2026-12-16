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

  it('frames wider in portrait than landscape', () => {
    const f = { span: 0, shift: 0, y: 0, maxH: 0 };
    const portrait = framingFor(390 / 844, f).span;
    const landscape = framingFor(844 / 390, f).span;
    expect(portrait).toBeGreaterThan(landscape);
  });
});
