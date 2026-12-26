/**
 * The island (D-032, "Storm Carnival"): warm earth blocks with checkered grass tops on a lit
 * teal lagoon under a twilight-indigo backdrop, bright moving water with sparkles, pale ice,
 * chasms down to the sea, stone rocks and hills, and cream houses with red roofs and lamps.
 *
 * The static parts (columns and tops) are instance lists, rebuilt only when a tile changes.
 * Water (it moves), houses (lamps, shake, see-through), rocks and mountains (see-through) are
 * drawn each frame through the Drawer, with no allocation.
 */

import { plane } from '@thunderclap-engine/engine/geom';
import type {
  InstanceList,
  InstanceParams,
  PointLight,
  Renderer,
} from '@thunderclap-engine/engine/render';
import { type Mesh, Transform } from '@thunderclap-engine/engine/render';
import { LOOK, type SkyPaint } from '../game/look';
import { PALETTE } from '../game/palette';
import type { Coord } from '../rules/types';
import type { Assets } from './assets';
import { GLOW, HEX, lin, lin3, mixLin } from './colors';
import type { Drawer } from './draw';
import {
  type BoardSpace,
  GAP,
  HOUSE_H,
  ICE_Y,
  LAND_Y,
  MOUNTAIN_H,
  ROCK_H,
  ROOF_H,
  SEA_Y,
  TOP_SLAB,
  WATER_Y,
} from './layout';
import type { BoardModel } from './model';
import { TERRAIN_FADE } from './occlusion';

/** The column bottoms sink into the sea. */
const BASE_Y = SEA_Y + 0.25;
const SIZE = 1 - GAP;
/** A chasm's lip (board8): how far the pale band reaches in from the edge of its rim tiles. */
const LIP = 0.07;
/** Houses get a lamp each, up to this many (fx keeps the rest of the 16 point lights). */
export const MAX_LAMPS = 8;
/**
 * The water's and sea's light layer. The lamps light layer 1 only, so they skip it: a lamp's
 * specular on the glossy water read as a light spot floating off the house (board4c).
 */
export const WATER_LAYER = 4;

/**
 * Tints (linear). The scene is lit by a warm key and a cool fill (index.ts) and graded with
 * ACES, so tints sit a little under their palette hex to land near it on screen.
 */
/**
 * board13: the neutral the grass is calmed toward (a slate green, no strong hue). calm15 (panel:
 * "the board is too textured to be a game surface", grayscale: units must be the lightest band):
 * a step darker and greyer, so the ground is the board's darkest, quietest band.
 */
const GROUND_CALM = '#434c4a';
/** calm15: how far the grass is pulled to GROUND_CALM (was 0.42). */
const CALM_T = 0.72;
/** Mix two hex colours in sRGB, as a hex (for a mix of a mix at module load). */
function mixHex(a: string, b: string, t: number): string {
  const p = (h: string, i: number) => Number.parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  let o = '#';
  for (let i = 0; i < 3; i++) {
    const v = Math.round(p(a, i) + (p(b, i) - p(a, i)) * t);
    o += v.toString(16).padStart(2, '0');
  }
  return o;
}
/** The look's tint drive per material (game/look.ts). */
const K = LOOK.tint;
const T = {
  side: lin(PALETTE.earth, 1, K.side),
  // board13 (research "three value bands": quiet, mid-dark, flat ground): the grass is pulled
  // toward a calm grey-green and a little down, and the checker's two tones sit close (it was
  // the board's loudest pattern in grey), so units, telegraphs and targets read over it.
  dry: mixLin(PALETTE.grass, GROUND_CALM, CALM_T, K.dry * 0.8),
  dryAlt: mixLin(PALETTE.grassAlt, GROUND_CALM, CALM_T, K.dry * 0.77),
  // calm15: wet ground is one flat, darker, cooler tint of the ground (matte, no gloss), never an
  // outline or a ripple.
  wet: mixLin(mixHex(PALETTE.grass, GROUND_CALM, CALM_T), '#2c5a72', 0.5, K.wet * 0.7),
  // calm15: a water tile reads by its shape (a sunken slab) and a cool tint, not a bright glossy
  // teal: desaturated toward the deep slate so it stays inside the ground band.
  water: mixLin(PALETTE.water, '#1c3a48', 0.5, K.water * 0.85),
  // marks17 (visual panel #5: ice was the brightest thing on screen, and the cyan move frames on
  // it read white on white): a mid-value, cool slate-blue sheet, still the lightest ground, but
  // under the units, the marks and the move frames in grey.
  ice: mixLin(PALETTE.ice, '#2a78b0', 0.6, 0.62),
  // calm15: rocks a step down so in grey they sit under the units, not beside them.
  rock: lin(PALETTE.stone, 1, K.rock * 0.82),
  rockDark: mixLin(PALETTE.stone, PALETTE.earthDark, 0.5, K.rock - 0.07),
  mountain: mixLin(PALETTE.stone, PALETTE.wall, 0.2, K.rock * 0.85),
  wall: lin(PALETTE.wall, 1, K.wall),
  roof: lin(PALETTE.roof, 1, K.roof),
  lamp: lin(HEX.lamp),
  dark: lin(HEX.outline, 1, 1.4),
  /** The backdrop's vertex colours carry the gradient; the tint only scales it. */
  sea: [LOOK.sky.lit, LOOK.sky.lit, LOOK.sky.lit, 1],
  sparkle: lin('#ffffff', 0.9),
  /**
   * board8 (critic: chasms read as dark-teal water): a chasm is a void. Its floor is near black,
   * two dark veils inside the hole fade its walls into the dark, and a pale stone lip edges
   * every land tile on its rim, so it reads as a drop, never as water.
   */
  void: lin('#020304', 1, 0.6),
  veil: lin('#010203', 0.5),
  lip: mixLin(PALETTE.stone, '#f4efe2', 0.35, 0.95),
};

/** The backdrop is mostly self-lit paint (its sky must not depend on the key). */
const SEA_EMIT = LOOK.sky.emit;
/** The backdrop: one wide sea plane, its gradient baked into vertex colours (built once). */
const SEA_SIZE = 90;
const SEA_SEGS = 150;
/** Sparkles on the lagoon: fixed spots (world x, z offsets from the island's edge), twinkling. */
const SPARKS = 18;

/** Smoothstep 0..1 over [a, b]. */
function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The sea plane's vertex colours: the look's storm sky and sea (`r` is the island's half-size). */
function paintSea(vertices: Float32Array, floats: number, r: number): void {
  paintSky(vertices, floats, r, LOOK.sky);
}

/** A cheap hash noise for the sky's cloud bands (build time only). */
function hash2(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x: number, y: number): number {
  let v = 0;
  let amp = 0.5;
  for (let o = 0; o < 3; o++) {
    v += vnoise(x, y) * amp;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.7;
    amp *= 0.5;
  }
  return v / 0.875;
}

/**
 * The look's backdrop (game/look.ts): the far side of the plane (top of the screen) is a
 * storm sky, a gradient from `top` down to a `horizon` haze, with layered cloud bands stretched
 * screen-wide (dark undersides, lit edges toward the glow) and a soft glow; the near side is a
 * deep sea with swell bands, and a lit lagoon hugs the island.
 */
function paintSky(vertices: Float32Array, floats: number, r: number, k: SkyPaint): void {
  const top = lin(k.top);
  const mid = lin(k.mid);
  const hor = lin(k.horizon);
  const sea = lin(k.sea);
  const deep = lin(k.deep);
  const shallow = lin(k.shallow);
  const cloud = lin(k.cloud);
  const lit = lin(k.cloudLit);
  const glow = lin(k.glow);
  // The board's far tip sits at v = -2r; the screen's top is about 7 units above it in portrait.
  const hv = -r * 0.9;
  const c = [0, 0, 0];
  for (let i = 0; i + floats <= vertices.length; i += floats) {
    const x = vertices[i]!;
    const z = vertices[i + 2]!;
    // v: screen-vertical (negative = top of the screen); u: screen-horizontal.
    const v = x + z;
    const u = x - z;
    const d = Math.max(0, Math.hypot(Math.max(0, Math.abs(x) - r), Math.max(0, Math.abs(z) - r)));
    // Sky above the horizon line (behind the island): top -> mid -> a hazy horizon.
    const g1 = smooth(-2 * r - 9, -2 * r - 1, v);
    const g2 = smooth(-2 * r - 2, hv, v);
    for (let j = 0; j < 3; j++) {
      let s = top[j]! + (mid[j]! - top[j]!) * g1;
      s += (hor[j]! - s) * g2;
      c[j] = s;
    }
    // Cloud bands: wide horizontal streaks, heavier high up.
    const n = fbm(u * 0.08, v * 0.3);
    const n2 = fbm(u * 0.16 + 40, v * 0.6 + 13);
    const dens = n * 0.72 + n2 * 0.28;
    const cover = k.cover * (1 - 0.45 * g2);
    const band = smooth(1 - cover, 1 - cover + 0.1, dens);
    const gd = Math.hypot((u - k.glowU) * 0.55, v - k.glowV);
    const glowK = Math.exp(-(gd * gd) / (k.glowR * k.glowR));
    const edge = Math.min(1, band * (1 - band) * 4);
    const cl = band * k.cloudK;
    for (let j = 0; j < 3; j++) {
      const under = cloud[j]! + (lit[j]! - cloud[j]!) * Math.min(1, edge * 0.5 + glowK * 0.9);
      c[j] = c[j]! + (under - c[j]!) * cl;
      c[j] = c[j]! + glow[j]! * glowK * k.glowK * (1 - cl * 0.5);
    }
    // The sea below the horizon: lit by the horizon near it, deep toward the screen's bottom,
    // swell bands and a faint cloud reflection; a lit lagoon hugs the island.
    const seaMask = smooth(hv - 0.5, hv + 1.5, v);
    const toDeep = smooth(hv, 2 * r + 12, v);
    const sw = Math.sin(v * 0.9 + fbm(u * 0.12, v * 0.12) * 4);
    const swell = smooth(0.2, 1, sw) * k.swell;
    const lagoon = 1 - smooth(0, 3.5, d);
    const refl = (fbm(u * 0.11, -v * 0.3 + 7) - 0.5) * 0.35;
    for (let j = 0; j < 3; j++) {
      let w = sea[j]! + (deep[j]! - sea[j]!) * toDeep;
      w += (hor[j]! - w) * (1 - smooth(hv, hv + 6, v)) * 0.45;
      w *= 1 + refl;
      w += (lit[j]! - w) * swell * 0.22 * (1 - lagoon);
      w += (shallow[j]! - w) * lagoon * 0.75;
      const m = Math.max(seaMask, lagoon);
      vertices[i + 8 + j] = c[j]! + (w - c[j]!) * m;
    }
    vertices[i + 11] = 1;
  }
}

const LAMP = lin3(HEX.lamp, 1);
/**
 * A hit house's roof holes (critic5): on the +z slope of the gable (ridge along x, the slope
 * the camera sees), its tilt and normal, and where each hole sits: along the ridge (x), how
 * far down the slope (0 ridge, 1 eave) and how long it runs.
 */
const ROOF_TILT = Math.atan2(ROOF_H, (0.62 + 0.1) / 2);
const ROOF_NZ = Math.sin(ROOF_TILT);
const ROOF_NY = Math.cos(ROOF_TILT);
const HOLE_X = [0.1, -0.17, 0.25];
const HOLE_K = [0.45, 0.6, 0.75];
const HOLE_W = [0.2, 0.15, 0.12];

export class Terrain {
  /** House tiles the shown preview hits, once per hit (set from the overlays; may repeat). */
  previewHits: readonly Coord[] = [];
  /** Occlusion fade per tile, 0..1 (occlusion.ts); null for none. */
  fade: Float32Array | null = null;
  /** 1 normally, 0 under reduced motion: scales the hit house's shake (the flash stays). */
  motion = 1;
  /** Scratch tint for a window the preview would put out (no per-frame allocation). */
  private readonly losing = new Float32Array(4);
  private readonly bodies: InstanceList;
  private readonly dryTops: InstanceList;
  private readonly wetTops: InstanceList;
  private readonly iceTops: InstanceList;
  private readonly t = new Transform();
  private readonly pDry: InstanceParams = { tint: T.dry };
  private readonly pDryAlt: InstanceParams = { tint: T.dryAlt };
  private readonly pWet: InstanceParams = { tint: T.wet };
  private readonly pIce: InstanceParams = { tint: T.ice, emissive: 0 };
  private readonly pSide: InstanceParams = { tint: T.side };
  private builtVersion = -1;
  private readonly renderer: Renderer;
  private seaMesh: Mesh | null = null;
  private seaFor = -1;
  /** Sparkle spots on the lagoon, world x, z (rebuilt with the sea for the board's size). */
  private readonly sparks = new Float32Array(SPARKS * 3);
  /** Lamp lights, preallocated; `lampCount` are live this frame. */
  readonly lamps: PointLight[] = [];
  lampCount = 0;

  constructor(
    renderer: Renderer,
    private readonly a: Assets,
    private readonly model: BoardModel,
    private readonly space: BoardSpace,
  ) {
    this.renderer = renderer;
    const cap = 16 * 16;
    this.bodies = renderer.createInstanceList(a.cube, a.solid, cap);
    this.dryTops = renderer.createInstanceList(a.cube, a.solid, cap);
    this.wetTops = renderer.createInstanceList(a.cube, a.solid, cap);
    this.iceTops = renderer.createInstanceList(a.cube, a.glossy, cap);
    for (let i = 0; i < MAX_LAMPS; i++) {
      // Layer 1 only: the lamps light the board, never the overlay marks on MARK_LAYER (a lamp
      // sits at its tile's corner, and near it any pale mark went white: board4b, critic3).
      this.lamps.push({
        position: new Float32Array(3),
        color: new Float32Array(3),
        radius: 2.6,
        layers: 1,
      });
    }
  }

  /** The sea plane for a board of half-size `r` (rebuilt only when the board's size changes). */
  private sea(r: number): Mesh {
    if (this.seaMesh && this.seaFor === r) return this.seaMesh;
    this.seaMesh?.destroy();
    const g = plane({ size: SEA_SIZE, segments: SEA_SEGS });
    paintSea(g.vertices, g.layout.floats, r);
    this.seaMesh = this.renderer.createMesh({ ...g, label: 'board-sea-plane' });
    this.seaFor = r;
    // Sparkles: scattered round the island, mostly on the near and side lagoon.
    for (let i = 0; i < SPARKS; i++) {
      const a = i * 2.399 + 0.7;
      const d = r + 0.8 + ((i * 37) % 11) * 0.42;
      this.sparks[i * 3] = Math.cos(a) * d;
      this.sparks[i * 3 + 1] = Math.sin(a) * d;
      this.sparks[i * 3 + 2] = (i * 0.618) % 1;
    }
    return this.seaMesh;
  }

  /** Rebuild the static lists if a tile changed since the last build. */
  private rebuild(): void {
    const m = this.model;
    if (this.builtVersion === m.terrainVersion) return;
    this.builtVersion = m.terrainVersion;
    this.bodies.clear();
    this.dryTops.clear();
    this.wetTops.clear();
    this.iceTops.clear();
    const t = this.t;
    t.setAxisAngle(0, 1, 0, 0);
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const tile = m.tiles[y * m.w + x]!;
        const wx = this.space.wx(x);
        const wz = this.space.wz(y);
        if (tile.kind === 'chasm') continue;
        // Column body: from the sea up to just under the top slab.
        const top = tile.kind === 'water' ? WATER_Y - 0.08 : LAND_Y - TOP_SLAB;
        const h = top - BASE_Y;
        t.setPosition(wx, BASE_Y + h / 2, wz).setScale(SIZE, h, SIZE);
        this.bodies.set(this.bodies.count, t, this.pSide);
        if (tile.kind === 'water') continue;
        t.setPosition(wx, LAND_Y - TOP_SLAB / 2, wz).setScale(SIZE, TOP_SLAB, SIZE);
        if (tile.kind === 'ice') {
          t.setPosition(wx, (LAND_Y - TOP_SLAB + ICE_Y) / 2, wz).setScale(
            SIZE,
            ICE_Y - (LAND_Y - TOP_SLAB),
            SIZE,
          );
          this.iceTops.set(this.iceTops.count, t, this.pIce);
        } else if (tile.kind === 'ground' && tile.wet > 0) {
          this.wetTops.set(this.wetTops.count, t, this.pWet);
        } else {
          // A checker of two greens: the grid reads without lines.
          this.dryTops.set(this.dryTops.count, t, (x + y) % 2 === 0 ? this.pDry : this.pDryAlt);
        }
      }
    }
  }

  /**
   * A chasm (board8): a black floor where the columns meet the sea, two dark veils down the
   * hole so its walls fade into the dark, and a pale lip on each land neighbour's edge. A unit
   * that falls is lost in the dark under the veils. No shadow casting, no new materials.
   */
  private chasm(d: Drawer, x: number, y: number, wx: number, wz: number): void {
    const a = this.a;
    d.mesh(a.cube, a.solid, wx, BASE_Y, wz, 1, 0.04, 1, 0, T.void, 1, 0, false);
    d.mesh(a.quad, a.mark, wx, LAND_Y - 0.3, wz, 1, 1, 1, 0, T.veil, 0.55, 0, false);
    d.mesh(a.quad, a.mark, wx, LAND_Y - 0.7, wz, 1, 1, 1, 0, T.veil, 1.4, 0, false);
    const m = this.model;
    for (let k = 0; k < 4; k++) {
      const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
      const ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      const n = m.tiles[ny * m.w + nx]!;
      if (n.kind === 'chasm' || n.kind === 'water') continue;
      // The lip: a thin pale band on the neighbour's top, along the shared edge.
      const top = n.kind === 'ice' ? ICE_Y : LAND_Y;
      const e = 0.5 - GAP / 2 - LIP / 2;
      const along = k < 2;
      d.mesh(
        a.cube,
        a.solid,
        wx + (k === 0 ? 1 - e : k === 1 ? -(1 - e) : 0) * (along ? 1 : 0),
        top + 0.004,
        wz + (k === 2 ? 1 - e : k === 3 ? -(1 - e) : 0) * (along ? 0 : 1),
        along ? LIP : SIZE,
        0.012,
        along ? SIZE : LIP,
        0,
        T.lip,
        1,
        0,
        false,
      );
    }
  }

  /**
   * Draw the island. `see` 0..1 fades houses and hills (see-through); `time` drives the water.
   * Lamps are written into `this.lamps` (the caller hands them to frame.lights).
   */
  draw(d: Drawer, time: number, see: number): void {
    this.rebuild();
    const f = d.frame!;
    const a = this.a;
    f.list(this.bodies);
    f.list(this.dryTops);
    f.list(this.wetTops);
    f.list(this.iceTops);

    // The lagoon and the twilight backdrop: one vertex-coloured plane, no fog sheet (a blended
    // full-screen layer cost ~0.3 ms GPU at phone size), and a few twinkling sparkles.
    d.receiveShadow = false;
    d.layers = WATER_LAYER;
    const half = Math.max(this.space.w, this.space.h) / 2;
    d.mesh(this.sea(half), a.sea, 0, SEA_Y, 0, 1, 1, 1, 0, T.sea, 1, SEA_EMIT, false);
    const sp = this.sparks;
    const sparks = LOOK.sky.sparkles ? SPARKS : 0;
    for (let i = 0; i < sparks; i++) {
      const tw = Math.sin(time * 2.2 + sp[i * 3 + 2]! * 6.283);
      if (tw < 0.35) continue;
      const k = (tw - 0.35) / 0.65;
      const s = 0.04 + 0.06 * k;
      d.mesh(
        a.quad,
        a.mark,
        sp[i * 3]!,
        SEA_Y + 0.02,
        sp[i * 3 + 1]!,
        s,
        1,
        s,
        Math.PI / 4,
        T.sparkle,
        0.8 * k,
        0.9 * k,
        false,
      );
    }
    d.layers = 1;
    d.receiveShadow = true;

    const m = this.model;
    const fade = this.fade;
    this.lampCount = 0;
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const tile = m.tiles[y * m.w + x]!;
        const wx = this.space.wx(x);
        const wz = this.space.wz(y);
        // See-through fades every hill and house; occlusion fades only the ones in the way.
        const occ = fade ? (fade[y * m.w + x] ?? 0) * TERRAIN_FADE : 0;
        const tsee = Math.max(see, occ);
        const ghost = tsee > 0.001;
        const alpha = 1 - 0.78 * tsee;
        const solid = ghost ? a.ghost : a.solid;
        switch (tile.kind) {
          case 'water': {
            // Water is off the lamps' layer: a lamp's specular on the glossy top read as a
            // floating light spot beside the house (board4c). The moon and fx lights still reach it.
            d.layers = WATER_LAYER;
            // calm15 (one thing moves at a time): the slab holds still and matte.
            const bob = 0;
            const th = 0.08;
            d.mesh(
              a.cube,
              a.solid,
              wx,
              WATER_Y - th / 2 + bob,
              wz,
              SIZE,
              th,
              SIZE,
              0,
              T.water,
              1,
              0,
              false,
            );
            d.layers = 1;
            break;
          }
          case 'rock': {
            const h = ROCK_H;
            const r = ((x * 7 + y * 13) % 5) * 0.12 - 0.24;
            d.mesh(
              a.cube,
              solid,
              wx,
              LAND_Y + h / 2,
              wz,
              0.66,
              h,
              0.62,
              r,
              T.rock,
              alpha,
              0,
              !ghost,
            );
            d.mesh(
              a.cube,
              solid,
              wx + 0.18,
              LAND_Y + 0.13,
              wz - 0.16,
              0.34,
              0.26,
              0.3,
              r + 0.6,
              T.rockDark,
              alpha,
              0,
              !ghost,
            );
            break;
          }
          case 'mountain': {
            d.mesh(
              a.peak,
              solid,
              wx,
              LAND_Y,
              wz,
              0.9,
              MOUNTAIN_H,
              0.9,
              0,
              T.mountain,
              alpha,
              0,
              !ghost,
            );
            d.mesh(
              a.peak,
              solid,
              wx + 0.22,
              LAND_Y,
              wz + 0.2,
              0.5,
              MOUNTAIN_H * 0.55,
              0.5,
              0.4,
              T.rock,
              alpha,
              0,
              !ghost,
            );
            break;
          }
          case 'house':
            this.house(d, x, y, wx, wz, tile.hits, tile.shake, time, tsee, see > 0.001);
            break;
          case 'chasm':
            this.chasm(d, x, y, wx, wz);
            break;
          default:
            break;
        }
      }
    }
  }

  private house(
    d: Drawer,
    x: number,
    y: number,
    wx0: number,
    wz0: number,
    hits: number,
    shake: number,
    time: number,
    see: number,
    /** Seeing through (lit windows go too); an occlusion fade keeps them. */
    through: boolean,
  ): void {
    const a = this.a;
    const ghost = see > 0.001;
    const alpha = 1 - 0.8 * see;
    const mat = ghost ? a.ghost : a.solid;
    const s = shake > 0 ? Math.sin(time * 70) * 0.05 * shake * this.motion : 0;
    const wx = wx0 + s;
    const wz = wz0 - s * 0.5;
    const w = 0.62;
    d.mesh(a.cube, mat, wx, LAND_Y + HOUSE_H / 2, wz, w, HOUSE_H, w, 0, T.wall, alpha, 0, !ghost);
    // Gable roof, ridge along x, overhanging the walls a little.
    d.mesh(
      a.roof,
      mat,
      wx,
      LAND_Y + HOUSE_H,
      wz,
      w + 0.12,
      ROOF_H,
      w + 0.1,
      0,
      T.roof,
      alpha,
      0,
      !ghost,
    );
    // Chimney: a hit house has lost it (critic5: a damaged house read as a healthy one).
    if (hits === 0) {
      d.mesh(
        a.cube,
        mat,
        wx - 0.16,
        LAND_Y + HOUSE_H + ROOF_H * 0.6,
        wz - 0.12,
        0.09,
        0.26,
        0.09,
        0,
        T.dark,
        alpha,
        0,
        !ghost,
      );
    }
    // A hit house shows it unlit, by shape (critic5: a damaged house read as a healthy one):
    // a crack down each wall the camera sees and a hole in the roof, one more per hit. The hole
    // is a whitewash rim (the broken plaster) round a black gap; nothing here glows.
    for (let i = 0; i < hits && i < 3; i++) {
      const k = HOLE_K[i]!;
      const hx = wx + HOLE_X[i]!;
      const hy = LAND_Y + HOUSE_H + ROOF_H * (1 - k);
      const hz = wz + ((w + 0.1) / 2) * k;
      const hw = HOLE_W[i]!;
      d.meshTilt(
        a.cube,
        mat,
        hx,
        hy + ROOF_NY * 0.01,
        hz + ROOF_NZ * 0.01,
        hw + 0.06,
        0.02,
        0.2,
        0,
        ROOF_TILT,
        T.wall,
        alpha,
        0,
        false,
      );
      d.meshTilt(
        a.cube,
        mat,
        hx,
        hy + ROOF_NY * 0.02,
        hz + ROOF_NZ * 0.02,
        hw,
        0.02,
        0.13,
        0,
        ROOF_TILT,
        T.dark,
        alpha,
        0,
        false,
      );
    }
    if (hits > 0) {
      // Two strokes each, a zigzag from the eaves down between the windows.
      const fx = wx + w / 2 + 0.008;
      const fz = wz + w / 2 + 0.008;
      for (let j = 0; j < 2; j++) {
        const cy = LAND_Y + (j === 0 ? 0.37 : 0.19);
        const t = j === 0 ? 0.45 : -0.35;
        const off = j === 0 ? 0.03 : -0.005;
        d.meshTilt(a.cube, mat, fx, cy, wz + off, 0.012, 0.2, 0.024, 0, t, T.dark, alpha, 0, false);
        if (hits > 1) {
          d.meshTilt(
            a.cube,
            mat,
            wx - off,
            cy,
            fz,
            0.012,
            0.2,
            0.024,
            Math.PI / 2,
            t,
            T.dark,
            alpha,
            0,
            false,
          );
        }
      }
    }
    // Windows on the two faces the camera sees (+x and +z): two each, one door-height lamp.
    // A hit house loses one window per hit; a dark window still has people behind it.
    let lit = 0;
    const flicker = 0.92 + 0.08 * Math.sin(time * 9 + x * 3.1 + y * 1.7);
    // A preview that hits this house dims the windows it would put out, blinking with the
    // preview's signal frame, so the cost reads on the house itself before you commit.
    let pending = 0;
    const ph = this.previewHits;
    for (let i = 0; i < ph.length; i++) if (ph[i]!.x === x && ph[i]!.y === y) pending++;
    const dim = 0.12 + 0.18 * (0.5 + 0.5 * Math.sin(time * 7));
    let litK = 0;
    for (let i = 0; i < 4; i++) {
      const on = i >= hits;
      const losing = on && i < hits + pending;
      if (on) lit++;
      const glow = losing ? dim : 1;
      if (on) litK += glow;
      let tint: ArrayLike<number> = on ? T.lamp : T.dark;
      if (losing) {
        // Most of the way to a dark pane, breathing back a little with the blink.
        const w = this.losing;
        const k = 0.25 + 0.5 * dim;
        for (let c = 0; c < 3; c++) w[c] = T.dark[c]! + (T.lamp[c]! - T.dark[c]!) * k;
        w[3] = 1;
        tint = w;
      }
      const side = i < 2;
      const o = (i % 2 === 0 ? -1 : 1) * 0.14;
      const px = side ? wx + w / 2 + 0.006 : wx + o;
      const pz = side ? wz + o : wz + w / 2 + 0.006;
      const sx = side ? 0.012 : 0.12;
      const sz = side ? 0.12 : 0.012;
      if (through && on) continue;
      d.mesh(
        a.cube,
        on ? a.solid : mat,
        px,
        LAND_Y + 0.27,
        pz,
        sx,
        0.15,
        sz,
        0,
        tint,
        on ? 1 : alpha,
        on ? GLOW.lampWindow * flicker * glow : 0,
        false,
      );
    }
    if (this.lampCount < MAX_LAMPS && lit > 0 && !through) {
      const l = this.lamps[this.lampCount++]!;
      const p = l.position as Float32Array;
      p[0] = wx0 + 0.5;
      p[1] = LAND_Y + 0.35;
      p[2] = wz0 + 0.5;
      const c = l.color as Float32Array;
      const k = 1.5 * (litK / 4) * flicker;
      c[0] = LAMP[0] * k;
      c[1] = LAMP[1] * k;
      c[2] = LAMP[2] * k;
    }
  }

  destroy(): void {
    this.seaMesh?.destroy();
    this.bodies.destroy();
    this.dryTops.destroy();
    this.wetTops.destroy();
    this.iceTops.destroy();
  }
}
