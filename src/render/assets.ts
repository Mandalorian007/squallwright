/**
 * The diorama's GPU assets: a handful of white materials (coloured per instance by tint) and
 * the meshes every board shares. Built once per render layer; nothing here is per frame.
 */
import {
  box,
  cylinder,
  extrude,
  type Geometry,
  icosphere,
  mergeGeometry,
  plane,
  torus,
  transformGeometry,
} from '@thunderclap-engine/engine/geom';
import {
  createStandardMaterial,
  type Material,
  type Mesh,
  type Renderer,
} from '@thunderclap-engine/engine/render';

export interface Assets {
  /** Rough slate, moss, whitewash. */
  solid: Material;
  /** Wet: water, wet ground, ice. Low roughness so the lamps streak across it. */
  glossy: Material;
  /** The black sea: very glossy, almost a mirror for the lamps and lightning. */
  sea: Material;
  /** See-through and the sea-level fog sheets (alpha from the tint). */
  ghost: Material;
  /** Marks drawn over the board (hover, reach, intents, preview): blended, two-sided. */
  mark: Material;
  cube: Mesh;
  /** Unit sphere (radius 0.5). */
  ball: Mesh;
  /** Cylinder r 0.5, h 1, centred. */
  rod: Mesh;
  /** A square pyramid, base 1×1 at y = 0, apex at y = 1 (mountains, roofs of rocks). */
  peak: Mesh;
  /** A gable roof prism: base 1 wide along x, 1 deep along z, ridge 1 high, base at y = 0. */
  roof: Mesh;
  /** A flat square outline on y = 0, outer 1×1, line 0.07 (hover, reach, targets). */
  frame: Mesh;
  /** Four corner brackets of a 1×1 square on y = 0 (selection, chain tiles). */
  brackets: Mesh;
  /** A flat arrow on y = 0 pointing +x, from x = -0.5 to x = 0.5 (pushes, intents). */
  arrow: Mesh;
  /** A flat ring on y = 0, radius 0.36 (spawn marks). */
  ring: Mesh;
  /** A flat X on y = 0 spanning 1×1 (kill marks). */
  cross: Mesh;
  /** A flat burst (eight spikes) on y = 0 spanning 1×1 (bump marks). */
  burst: Mesh;
  /** A flat diagonal hatch over a 1×1 square on y = 0 (weather bands). */
  hatch: Mesh;
  /** A flat 1×1 quad on y = 0 (fills, fog sheets, the sea). */
  quad: Mesh;
  /** The intent frame: a 1×1 outline in dashes (1/6 of the edge) and gaps (1/12), a11y R1. */
  dashFrame: Mesh;
  /** A zigzag along x from -0.5 to 0.5, standing in the XY plane (charge chains, a11y R1). */
  zigzag: Mesh;
  /** A target (a circle with four ticks) standing in the XY plane, radius 0.25 (house threat). */
  target: Mesh;
  /** The same target in fatter strokes: its dark edge, drawn just behind it. */
  targetEdge: Mesh;
  destroy(): void;
}

/** Lay a profile in the XY plane flat onto XZ (profile y becomes -z), `t` thick, base at y=0. */
function flat(g: Geometry, t: number): Geometry {
  // Row-major 3×4 (transformGeometry's format: translation in the 4th column): (x, y, z) ->
  // (x, -z, y), lifted so the slab sits on y = 0.
  const m = [1, 0, 0, 0, 0, 0, -1, t / 2, 0, 1, 0, 0];
  return transformGeometry(g, m);
}

function slab(profile: number[], t = 0.02): Geometry {
  return flat(extrude(profile, { depth: t }), t);
}

/** A thin box from (x0, z0) to (x1, z1) on y = 0. */
function bar(x0: number, z0: number, x1: number, z1: number, t = 0.02): Geometry {
  const sx = Math.abs(x1 - x0);
  const sz = Math.abs(z1 - z0);
  const g = box({ size: [sx, t, sz] });
  // Row-major 3×4: the translation sits in the 4th column. (Before 2026-12 it was written
  // column-major, so every bar collapsed onto the centre: frames and brackets drew as "+".)
  return transformGeometry(g, [1, 0, 0, (x0 + x1) / 2, 0, 1, 0, t / 2, 0, 0, 1, (z0 + z1) / 2]);
}

/** A thin box of length `len` and width `w` centred at (cx, cz), turned `a` radians about y. */
function stroke(cx: number, cz: number, len: number, w: number, a: number, t = 0.02): Geometry {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const g = box({ size: [len, t, w] });
  return transformGeometry(g, [c, 0, s, cx, 0, 1, 0, t / 2, -s, 0, c, cz]);
}

/** A thin box of length `len` and width `w` centred at (cx, cy) in the XY plane, turned `a`
 *  radians about z, `t` deep. */
function upright(cx: number, cy: number, len: number, w: number, a: number, t = 0.02): Geometry {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return transformGeometry(box({ size: [len, w, t] }), [c, -s, 0, cx, s, c, 0, cy, 0, 0, 1, 0]);
}

/** A target glyph in the XY plane: a ring of radius `r` and four ticks, strokes `w` wide. */
function targetGlyph(r: number, w: number): Geometry {
  const ring = transformGeometry(
    torus({ radius: r, tube: w / 2, segments: [6, 32] }),
    [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0],
  );
  const t = 0.11;
  return mergeGeometry(
    ring,
    upright(0, r, w, t, 0, w),
    upright(0, -r, w, t, 0, w),
    upright(r, 0, t, w, 0, w),
    upright(-r, 0, t, w, 0, w),
  );
}

export function createAssets(renderer: Renderer): Assets {
  const solid = createStandardMaterial(renderer, {
    label: 'board-solid',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.9,
  });
  const glossy = createStandardMaterial(renderer, {
    label: 'board-glossy',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.18,
    metallic: 0.05,
  });
  const sea = createStandardMaterial(renderer, {
    label: 'board-sea',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.12,
    metallic: 0.0,
  });
  const ghost = createStandardMaterial(renderer, {
    label: 'board-ghost',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.9,
    alphaMode: 'blend',
  });
  const mark = createStandardMaterial(renderer, {
    label: 'board-mark',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 1,
    alphaMode: 'blend',
    doubleSided: true,
  });

  const mk = (g: Geometry, label: string) => renderer.createMesh({ ...g, label });

  const L = 0.5;
  const W = 0.07;
  const frameG = mergeGeometry(
    bar(-L, -L, L, -L + W),
    bar(-L, L - W, L, L),
    bar(-L, -L + W, -L + W, L - W),
    bar(L - W, -L + W, L, L - W),
  );
  const B = 0.26;
  const bw = 0.08;
  const bracketParts: Geometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * L;
      const z = sz * L;
      bracketParts.push(
        bar(x, z, x - sx * B, z - sz * bw),
        bar(x, z - sz * bw, x - sx * bw, z - sz * B),
      );
    }
  }
  // Arrow pointing +x: shaft then head (profile y is -z after `flat`).
  const arrowG = slab([
    -0.5, -0.09, 0.08, -0.09, 0.08, -0.24, 0.5, 0, 0.08, 0.24, 0.08, 0.09, -0.5, 0.09,
  ]);
  const ringG = transformGeometry(
    torus({ radius: 0.34, tube: 0.045, segments: [6, 28] }),
    [1, 0, 0, 0, 0, 0.35, 0, 0.016, 0, 0, 1, 0],
  );
  const crossG = mergeGeometry(
    stroke(0, 0, 0.95, 0.14, Math.PI / 4),
    stroke(0, 0, 0.95, 0.14, -Math.PI / 4),
  );
  const burstParts: Geometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? 0.32 : 0.22;
    burstParts.push(stroke(Math.cos(a) * r, Math.sin(a) * r, r * 0.9, 0.07, a));
  }
  // Hatch: diagonal strokes clipped by hand to the unit square (five lines at 45°).
  const hatchParts: Geometry[] = [];
  for (let k = -2; k <= 2; k++) {
    const off = k * 0.2;
    // The line x - z = off, inside |x|,|z| <= 0.46.
    const x0 = Math.max(-0.46, -0.46 + off);
    const x1 = Math.min(0.46, 0.46 + off);
    const len = (x1 - x0) * Math.SQRT2;
    if (len <= 0.05) continue;
    const cx = (x0 + x1) / 2;
    // Along (1, 1), the line's own direction: it reads level on screen under the 45° camera.
    hatchParts.push(stroke(cx, cx - off, len, 0.045, -Math.PI / 4, 0.012));
  }
  // Roof prism: triangle profile in XY, extruded along z.
  const roofG = extrude([-0.5, 0, 0.5, 0, 0, 1], { depth: 1 });
  const peakG = transformGeometry(
    cylinder({ radius: [0.001, Math.SQRT1_2], height: 1, segments: [4, 1] }),
    // Turn 45° so the pyramid's base is the tile square, lift the base to y = 0.
    [Math.SQRT1_2, 0, Math.SQRT1_2, 0, 0, 1, 0, 0.5, -Math.SQRT1_2, 0, Math.SQRT1_2, 0],
  );

  // Dashed frame: each edge is gap/2, then dash and gap three times, then a dash and gap/2.
  const DASH = 1 / 6;
  const GAP = 1 / 12;
  const dashParts: Geometry[] = [];
  for (let k = 0; k < 4; k++) {
    const a = -L + GAP / 2 + k * (DASH + GAP);
    const b = a + DASH;
    dashParts.push(
      bar(a, -L, b, -L + W),
      bar(a, L - W, b, L),
      bar(-L, a, -L + W, b),
      bar(L - W, a, L, b),
    );
  }
  // Zigzag: eight legs across the unit length, amplitude 0.045 (about 3 px at 844×390).
  const ZIG = 8;
  const AMP = 0.045;
  const zigParts: Geometry[] = [];
  for (let i = 0; i < ZIG; i++) {
    const x0 = -0.5 + i / ZIG;
    const x1 = x0 + 1 / ZIG;
    const y0 = i % 2 === 0 ? -AMP : AMP;
    const y1 = -y0;
    const len = Math.hypot(x1 - x0, y1 - y0) + 0.02;
    zigParts.push(
      upright((x0 + x1) / 2, (y0 + y1) / 2, len, 0.03, Math.atan2(y1 - y0, x1 - x0), 0.03),
    );
  }

  const assets: Assets = {
    solid,
    glossy,
    sea,
    ghost,
    mark,
    cube: mk(box(), 'board-cube'),
    ball: mk(icosphere({ radius: 0.5, subdivisions: 2 }), 'board-ball'),
    rod: mk(cylinder({ radius: 0.5, height: 1, segments: [10, 1] }), 'board-rod'),
    peak: mk(peakG, 'board-peak'),
    roof: mk(roofG, 'board-roof'),
    frame: mk(frameG, 'board-frame'),
    brackets: mk(mergeGeometry(...bracketParts), 'board-brackets'),
    arrow: mk(arrowG, 'board-arrow'),
    ring: mk(ringG, 'board-ring'),
    cross: mk(crossG, 'board-cross'),
    burst: mk(mergeGeometry(...burstParts), 'board-burst'),
    hatch: mk(mergeGeometry(...hatchParts), 'board-hatch'),
    quad: mk(plane({ size: 1 }), 'board-quad'),
    dashFrame: mk(mergeGeometry(...dashParts), 'board-dash-frame'),
    zigzag: mk(mergeGeometry(...zigParts), 'board-zigzag'),
    target: mk(targetGlyph(0.25, 0.045), 'board-target'),
    targetEdge: mk(targetGlyph(0.25, 0.095), 'board-target-edge'),
    destroy() {
      for (const m of [
        assets.cube,
        assets.ball,
        assets.rod,
        assets.peak,
        assets.roof,
        assets.frame,
        assets.brackets,
        assets.arrow,
        assets.ring,
        assets.cross,
        assets.burst,
        assets.hatch,
        assets.quad,
        assets.dashFrame,
        assets.zigzag,
        assets.target,
        assets.targetEdge,
      ]) {
        m.destroy?.();
      }
    },
  };
  return assets;
}
