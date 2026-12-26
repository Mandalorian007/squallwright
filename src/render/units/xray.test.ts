import { describe, expect, it } from 'vitest';
import { lin4, UNIT_HEX } from './colors';
import { buildKinds, MODEL_KINDS } from './kinds';
import {
  BOSSLINE_PX,
  buildXrayGeometry,
  HERO_EDGE_PX,
  KEYLINE_HEX,
  keylineTone,
  linePx,
  XRAY_MAX_JOINTS,
  XRAY_VERTEX_FLOATS,
  XRAY_WGSL,
  xrayTone,
} from './xray';

const kinds = buildKinds();
const geo = buildXrayGeometry(kinds);

describe('x-ray geometry', () => {
  it('gives every kind its own run of the merged buffers, in order and with no gaps', () => {
    let firstIndex = 0;
    let baseVertex = 0;
    for (const kind of MODEL_KINDS) {
      const r = geo.ranges[kind];
      let verts = 0;
      let idx = 0;
      for (const g of kinds[kind].def.groups) {
        verts += g.geometry.vertices.length / g.geometry.layout.floats;
        idx += g.geometry.indices.length;
      }
      expect(r.firstIndex).toBe(firstIndex);
      expect(r.baseVertex).toBe(baseVertex);
      expect(r.indexCount).toBe(idx);
      expect(r.indexCount % 3).toBe(0);
      firstIndex += idx;
      baseVertex += verts;
    }
    expect(geo.indices.length).toBe(firstIndex);
    expect(geo.vertices.length).toBe(baseVertex * XRAY_VERTEX_FLOATS);
  });

  it('keeps every index inside its kind and every vertex on one of its joints', () => {
    MODEL_KINDS.forEach((kind, ki) => {
      const r = geo.ranges[kind];
      const next = MODEL_KINDS[ki + 1];
      const count = (next ? geo.ranges[next].baseVertex : geo.vertices.length / 4) - r.baseVertex;
      const joints = kinds[kind].def.joints.length;
      expect(joints).toBeLessThanOrEqual(XRAY_MAX_JOINTS);
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        expect(geo.indices[i]!).toBeLessThan(count);
      }
      for (let v = r.baseVertex; v < r.baseVertex + count; v++) {
        const j = geo.vertices[v * XRAY_VERTEX_FLOATS + 3]!;
        expect(Number.isInteger(j) && j >= 0 && j < joints).toBe(true);
      }
    });
  });

  it('keeps the model positions (the silhouette is the unit, not a stand-in)', () => {
    const g = kinds.wren.def.groups[0]!;
    const r = geo.ranges.wren;
    const o = r.baseVertex * XRAY_VERTEX_FLOATS;
    expect(geo.vertices[o]).toBe(g.geometry.vertices[0]);
    expect(geo.vertices[o + 1]).toBe(g.geometry.vertices[1]);
    expect(geo.vertices[o + 2]).toBe(g.geometry.vertices[2]);
    expect(geo.vertices[o + 3]).toBe(g.joint);
  });
});

describe('x-ray look', () => {
  it('rims a wright in its own colour and every Drowned in the enemy lilac (units14)', () => {
    const tones = new Set(['wren', 'osric', 'hesper'].map((k) => xrayTone(k as 'wren').join()));
    expect(tones.size).toBe(3);
    const lilac = lin4(KEYLINE_HEX).slice(0, 3).join();
    for (const kind of MODEL_KINDS) {
      if (kind === 'wren' || kind === 'osric' || kind === 'hesper') continue;
      expect(xrayTone(kind).join()).toBe(lilac);
    }
  });

  it('edges a boss in the boss violet, wider than the Drowned keyline (boss5)', () => {
    expect(keylineTone('boss').join()).toBe(lin4(UNIT_HEX.boss).slice(0, 3).join());
    expect(keylineTone('boss').join()).not.toBe(keylineTone().join());
    expect(BOSSLINE_PX).toBeGreaterThanOrEqual(3);
  });

  it('shows each side colour outside the shared ink line (units14)', () => {
    expect(linePx('keyline')).toBeGreaterThan(HERO_EDGE_PX);
    expect(linePx('boss')).toBeGreaterThan(linePx('keyline'));
    expect(linePx('hero')).toBeGreaterThan(HERO_EDGE_PX);
  });

  it('keeps the enemy rim off the danger, move and hero hues (units14, render README)', () => {
    const hue = (hex: string): number => {
      const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
      const mx = Math.max(r!, g!, b!);
      const d = mx - Math.min(r!, g!, b!);
      const h = mx === r ? ((g! - b!) / d) % 6 : mx === g ? (b! - r!) / d + 2 : (r! - g!) / d + 4;
      return (h * 60 + 360) % 360;
    };
    const far = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) > 40;
    const rim = hue(KEYLINE_HEX);
    for (const other of [
      '#e0442a',
      '#4fe0f0',
      UNIT_HEX.idWren,
      UNIT_HEX.idOsric,
      UNIT_HEX.idHesper,
    ])
      expect(far(rim, hue(other))).toBe(true);
  });

  it('never glows: no stage writes anything but zero to the emissive target', () => {
    const writes = XRAY_WGSL.match(/o\.emissive = [^;]+;/g) ?? [];
    expect(writes.length).toBeGreaterThan(0);
    for (const w of writes) expect(w).toBe('o.emissive = vec4f(0.0, 0.0, 0.0, a);');
  });

  it('tests against the depth of the unit box, so a unit in the open draws nothing', () => {
    expect(XRAY_WGSL).toContain('@builtin(frag_depth)');
    expect(XRAY_WGSL).toContain('fn box_depth');
  });
});
