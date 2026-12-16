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
  /**
   * As `mark`, but drawn over the scene without a depth test (glow5): a skill target's ring at
   * a unit's feet, which the unit's model would otherwise hide.
   */
  markTop: Material;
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
  /** The target laid flat on y = 0, radius 0.3: "an orange ring" on every tile a Drowned hits. */
  hitRing: Mesh;
  /** An upward chevron standing in the XY plane, 0.4 wide (spawn marks: something rises). */
  chevron: Mesh;
  /** The same chevron in fatter strokes: its dark edge. */
  chevronEdge: Mesh;
  /** A six-armed rime flake, flat on y = 0, radius 0.3 (frost: the Choir's song, frost bands). */
  flake: Mesh;
  /** A lightning bolt standing in the XY plane, 0.5 tall, centred (squall marks). */
  bolt: Mesh;
  /** One chain link: a flat oval ring along x, 0.3 long (the Anchor's chain over a tile). */
  link: Mesh;
  /** Short falling streaks standing in the XY plane, 1 tall (rain bands). */
  drops: Mesh;
  /** "×2".."×6" standing in the XY plane, 0.36 tall (stacked hits, C7); index n - 2. */
  badges: Mesh[];
  /** The same badges in fatter strokes: their dark edges. */
  badgeEdges: Mesh[];
  /** "-1".."-6" standing in the XY plane (the HP an aimed action takes); index n - 1. */
  minus: Mesh[];
  /** Their dark edges. */
  minusEdges: Mesh[];
  /** A skull standing in the XY plane, 0.39 tall, centred: "this dies" (glyph9). */
  skull: Mesh;
  /** The skull's dark backing: its whole silhouette, filled and grown; shows in its eyes. */
  skullEdge: Mesh;
  /** A flat square outline like `frame`, with a hairline 0.035 line (hover, pending, reach). */
  thinFrame: Mesh;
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

/** An upward chevron in the XY plane, strokes `w` wide (spawn marks). */
function chevronGlyph(w: number): Geometry {
  const a = Math.PI / 4;
  const len = 0.3;
  const h = (len / 2) * Math.sin(a);
  const dx = (len / 2) * Math.cos(a);
  return mergeGeometry(upright(-dx, -h, len, w, a, w), upright(dx, -h, len, w, -a, w));
}

/** Seven-segment strokes for the badge digits (a top, b top-right, ... g middle). */
const SEGMENTS: Record<number, string> = {
  1: 'bc',
  2: 'abged',
  3: 'abgcd',
  4: 'fgbc',
  5: 'afgcd',
  6: 'afgedc',
};

/** "×n" (or "-n" with `minus`) in the XY plane, 0.36 tall, strokes `w` wide, centred. */
function badgeGlyph(n: number, w: number, minus = false): Geometry {
  const H = 0.36;
  const W = 0.2;
  const parts: Geometry[] = [];
  // The ×, smaller than the digit, to its left.
  const xs = 0.17;
  const cx = -0.16;
  if (minus) parts.push(upright(cx, 0, 0.16 + w, w, 0, w));
  else {
    parts.push(upright(cx, -0.04, xs * Math.SQRT2, w, Math.PI / 4, w));
    parts.push(upright(cx, -0.04, xs * Math.SQRT2, w, -Math.PI / 4, w));
  }
  const dx = 0.12;
  const seg: Record<string, Geometry> = {
    a: upright(dx, H / 2, W + w, w, 0, w),
    g: upright(dx, 0, W + w, w, 0, w),
    d: upright(dx, -H / 2, W + w, w, 0, w),
    f: upright(dx - W / 2, H / 4, H / 2 + w, w, Math.PI / 2, w),
    b: upright(dx + W / 2, H / 4, H / 2 + w, w, Math.PI / 2, w),
    e: upright(dx - W / 2, -H / 4, H / 2 + w, w, Math.PI / 2, w),
    c: upright(dx + W / 2, -H / 4, H / 2 + w, w, Math.PI / 2, w),
  };
  for (const k of SEGMENTS[n] ?? '') parts.push(seg[k]!);
  return mergeGeometry(...parts);
}

/** The skull glyph's pixels, top row first ('#' bone, '.' empty). */
const SKULL = ['.#####.', '#######', '#..#..#', '#..#..#', '###.###', '.#####.', '.#.#.#.'];
/** Its backing: the same outline with every hole filled, so the eyes and teeth show dark. */
const SKULL_BACK = ['.#####.', '#######', '#######', '#######', '#######', '.#####.', '.#####.'];

/**
 * A pixel glyph in the XY plane, centred: each run of '#' in a row is one box, `p` per pixel,
 * grown by `grow` on every side, `t` deep.
 */
function pixelGlyph(rows: readonly string[], p: number, grow: number, t: number): Geometry {
  const parts: Geometry[] = [];
  const w = rows[0]!.length;
  const h = rows.length;
  for (let r = 0; r < h; r++) {
    const row = rows[r]!;
    let c = 0;
    while (c < w) {
      if (row[c] !== '#') {
        c++;
        continue;
      }
      let e = c;
      while (e < w && row[e] === '#') e++;
      const cx = ((c + e) / 2 - w / 2) * p;
      const cy = (h / 2 - r - 0.5) * p;
      parts.push(upright(cx, cy, (e - c) * p + 2 * grow, p + 2 * grow, 0, t));
      c = e;
    }
  }
  return mergeGeometry(...parts);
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
    roughness: 0.3,
    metallic: 0.05,
  });
  const sea = createStandardMaterial(renderer, {
    label: 'board-sea',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 0.35,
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
  const markTop = createStandardMaterial(renderer, {
    label: 'board-mark-top',
    baseColorFactor: [1, 1, 1, 1],
    roughness: 1,
    alphaMode: 'blend',
    doubleSided: true,
    depthTest: false,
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
  const T = 0.035;
  const thinFrameG = mergeGeometry(
    bar(-L, -L, L, -L + T),
    bar(-L, L - T, L, L),
    bar(-L, -L + T, -L + T, L - T),
    bar(L - T, -L + T, L, L - T),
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

  // Flake: three strokes through the centre, each with a pair of barbs near its tips.
  const flakeParts: Geometry[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    flakeParts.push(stroke(0, 0, 0.6, 0.05, a, 0.012));
    for (const r of [0.2, -0.2]) {
      const bx = Math.cos(a) * r;
      const bz = -Math.sin(a) * r;
      flakeParts.push(stroke(bx, bz, 0.12, 0.04, a + Math.PI / 2, 0.012));
    }
  }
  // Bolt: three legs, a zigzag falling from top right to bottom left.
  const boltPts = [0.1, 0.25, -0.06, 0.02, 0.07, 0.0, -0.1, -0.25];
  const boltParts: Geometry[] = [];
  for (let i = 0; i + 3 < boltPts.length; i += 2) {
    const x0 = boltPts[i]!;
    const y0 = boltPts[i + 1]!;
    const x1 = boltPts[i + 2]!;
    const y1 = boltPts[i + 3]!;
    const len = Math.hypot(x1 - x0, y1 - y0) + 0.05;
    boltParts.push(
      upright((x0 + x1) / 2, (y0 + y1) / 2, len, 0.06, Math.atan2(y1 - y0, x1 - x0), 0.04),
    );
  }
  // Drops: four short streaks at staggered heights, slanted a little with the wind.
  const dropParts: Geometry[] = [];
  const DROPS = [
    [-0.3, 0.3],
    [-0.1, -0.15],
    [0.1, 0.2],
    [0.3, -0.3],
  ];
  for (const [x, y] of DROPS)
    dropParts.push(upright(x!, y!, 0.22, 0.025, Math.PI / 2 + 0.15, 0.02));
  const linkG = transformGeometry(
    torus({ radius: 0.5, tube: 0.12, segments: [6, 16] }),
    // Flatten to an oval 0.3 long (x), 0.16 wide (z), thin in y.
    [0.3, 0, 0, 0, 0, 0.06, 0, 0.01, 0, 0, 0.16, 0],
  );
  const flatTarget = transformGeometry(
    targetGlyph(0.3, 0.05),
    [1, 0, 0, 0, 0, 0, -1, 0.012, 0, 1, 0, 0],
  );

  const assets: Assets = {
    solid,
    glossy,
    sea,
    ghost,
    mark,
    markTop,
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
    hitRing: mk(flatTarget, 'board-hit-ring'),
    chevron: mk(chevronGlyph(0.06), 'board-chevron'),
    chevronEdge: mk(chevronGlyph(0.12), 'board-chevron-edge'),
    flake: mk(mergeGeometry(...flakeParts), 'board-flake'),
    bolt: mk(mergeGeometry(...boltParts), 'board-bolt'),
    link: mk(linkG, 'board-link'),
    drops: mk(mergeGeometry(...dropParts), 'board-drops'),
    badges: [2, 3, 4, 5, 6].map((n) => mk(badgeGlyph(n, 0.05), `board-badge-${n}`)),
    badgeEdges: [2, 3, 4, 5, 6].map((n) => mk(badgeGlyph(n, 0.1), `board-badge-edge-${n}`)),
    minus: [1, 2, 3, 4, 5, 6].map((n) => mk(badgeGlyph(n, 0.05, true), `board-minus-${n}`)),
    minusEdges: [1, 2, 3, 4, 5, 6].map((n) =>
      mk(badgeGlyph(n, 0.1, true), `board-minus-edge-${n}`),
    ),
    thinFrame: mk(thinFrameG, 'board-thin-frame'),
    skull: mk(pixelGlyph(SKULL, 0.056, 0.001, 0.05), 'board-skull'),
    skullEdge: mk(pixelGlyph(SKULL_BACK, 0.056, 0.026, 0.1), 'board-skull-edge'),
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
        assets.hitRing,
        assets.chevron,
        assets.chevronEdge,
        assets.flake,
        assets.bolt,
        assets.link,
        assets.drops,
        ...assets.badges,
        ...assets.badgeEdges,
        ...assets.minus,
        ...assets.minusEdges,
        assets.thinFrame,
        assets.skull,
        assets.skullEdge,
      ]) {
        m.destroy?.();
      }
    },
  };
  return assets;
}
