/**
 * The island: slate columns on a black sea, moss and wet tops, low moving water, pale ice,
 * chasms down to the sea, rocks and mountains, and whitewashed houses with lamp windows.
 *
 * The static parts (columns and tops) are instance lists, rebuilt only when a tile changes.
 * Water (it moves), houses (lamps, shake, see-through), rocks and mountains (see-through) are
 * drawn each frame through the Drawer, with no allocation.
 */
import type {
  InstanceList,
  InstanceParams,
  PointLight,
  Renderer,
} from '@thunderclap-engine/engine/render';
import { Transform } from '@thunderclap-engine/engine/render';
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
/** Houses get a lamp each, up to this many (fx keeps the rest of the 16 point lights). */
export const MAX_LAMPS = 8;
/**
 * The water's and sea's light layer. The lamps light layer 1 only, so they skip it: a lamp's
 * specular on the glossy water read as a light spot floating off the house (board4c).
 */
export const WATER_LAYER = 4;

const T = {
  side: lin(HEX.sideRight, 1, 1.05),
  // Moss tops, pre-warmed against the blue-green moon and ambient so the lit top lands on
  // moss #56704f on screen (critic P1-3; sampled in battle at 844x390, see board2.md).
  dry: [0.132, 0.137, 0.073, 1],
  dryEdge: [0.145, 0.167, 0.082, 1],
  wet: mixLin(HEX.wet, HEX.deepSea, 0.45, 0.8),
  water: mixLin(HEX.tide, HEX.deepSea, 0.25, 0.85),
  ice: lin(HEX.ice, 1, 0.62),
  rock: mixLin(HEX.slate, HEX.bone, 0.12, 0.62),
  rockDark: mixLin(HEX.slate, HEX.outline, 0.3, 0.6),
  mountain: mixLin(HEX.slate, HEX.bone, 0.16, 0.6),
  wall: lin(HEX.whitewash, 1, 0.26),
  roof: lin(HEX.roof, 1, 0.75),
  lamp: lin(HEX.lamp),
  dark: lin(HEX.outline, 1, 1.4),
  sea: lin(HEX.deepSea, 1, 0.55),
  fog: lin(HEX.deepSea, 0.62, 0.9),
};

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
  private readonly pWet: InstanceParams = { tint: T.wet };
  private readonly pIce: InstanceParams = { tint: T.ice, emissive: 0.06 };
  private readonly pSide: InstanceParams = { tint: T.side };
  private builtVersion = -1;
  /** Lamp lights, preallocated; `lampCount` are live this frame. */
  readonly lamps: PointLight[] = [];
  lampCount = 0;

  constructor(
    renderer: Renderer,
    private readonly a: Assets,
    private readonly model: BoardModel,
    private readonly space: BoardSpace,
  ) {
    const cap = 16 * 16;
    this.bodies = renderer.createInstanceList(a.cube, a.solid, cap);
    this.dryTops = renderer.createInstanceList(a.cube, a.solid, cap);
    this.wetTops = renderer.createInstanceList(a.cube, a.glossy, cap);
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
          this.dryTops.set(this.dryTops.count, t, this.pDry);
        }
      }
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

    // The black sea, and one fog sheet lying on it so the columns fade into the dark. One sheet,
    // not a stack: each is a full-screen blended layer (three cost ~1 ms GPU at phone size).
    d.receiveShadow = false;
    d.layers = WATER_LAYER;
    d.mesh(a.quad, a.sea, 0, SEA_Y, 0, 80, 1, 80, 0, T.sea, 1, 0, false);
    d.mesh(a.quad, a.ghost, 0, SEA_Y + 0.5, 0, 80, 1, 80, 0, T.fog, 1, 0, false);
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
            const bob = Math.sin(time * 1.1 + x * 0.9 + y * 0.7) * 0.018;
            const th = 0.08;
            d.mesh(
              a.cube,
              a.glossy,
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
    this.bodies.destroy();
    this.dryTops.destroy();
    this.wetTops.destroy();
    this.iceTops.destroy();
  }
}
