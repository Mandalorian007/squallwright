/**
 * Build-time model assembly (never per frame). A model is a small joint tree plus parts: each
 * part is an engine geom primitive, placed in model space, painted a vertex colour and pinned to
 * one joint. Parts on the same joint with the same glow merge into one geometry, so a unit kind
 * is a handful of meshes, each drawn as one instanced batch for every unit of that kind.
 *
 * Model space: a tile is 1 × 1, feet at y 0, facing +z, the tile centre at the origin.
 */
import {
  box,
  cylinder,
  flatShade,
  GEOMETRY_FLOATS,
  type Geometry,
  icosphere,
  lathe,
  mergeGeometry,
  torus,
  transformGeometry,
  tube,
} from '@thunderclap-engine/engine/geom';
import { affine, trs } from './affine';
import { lin4 } from './colors';

/**
 * What a part gives off. `none` is lit only. `charge` (Wren's rod and jar) and `eye` (the
 * Drowned's eyes, counted as Signal light, D-010) may bloom. `rime` (Hesper's lantern and eyes)
 * is cold, bright but held under the bloom threshold.
 */
export type Glow = 'none' | 'charge' | 'eye' | 'rime';
export const GLOWS: readonly Glow[] = ['none', 'charge', 'eye', 'rime'];

export interface JointDef {
  name: string;
  parent: number;
  pivot: readonly [number, number, number];
}

export interface PartGroup {
  joint: number;
  glow: Glow;
  /** Emissive at a glow multiplier of 1 (0 for `none`). */
  power: number;
  geometry: Geometry;
}

export interface ModelDef {
  joints: JointDef[];
  groups: PartGroup[];
}

export interface Place {
  /** Position of the primitive's centre. */
  at: readonly [number, number, number];
  /** Scale (primitives are unit-sized: box 1, ball and cylinder diameter 1, height 1). */
  size?: number | readonly [number, number, number];
  /** pitch, yaw, roll in radians. */
  rot?: readonly [number, number, number];
  glow?: Glow;
  /** Emissive strength for a glowing part (the first part of a joint's glow group sets it). */
  power?: number;
  /** Faceted (flat) shading: the carved-miniature look. Default true. */
  flat?: boolean;
}

const M = affine();

export class ModelBuilder {
  readonly joints: JointDef[] = [];
  private readonly parts = new Map<number, Geometry[]>();
  private readonly power = new Map<number, number>();

  joint(name: string, parent: number, x: number, y: number, z: number): number {
    if (parent >= this.joints.length)
      throw new Error(`joint ${name}: parent ${parent} not yet defined`);
    this.joints.push({ name, parent, pivot: [x, y, z] });
    return this.joints.length - 1;
  }

  /** Any geometry (already coloured), placed. */
  geo(j: number, g: Geometry, p: Place): this {
    const s = p.size ?? 1;
    const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
    const [pitch, yaw, roll] = p.rot ?? [0, 0, 0];
    trs(M, p.at[0], p.at[1], p.at[2], pitch, yaw, roll, sx, sy, sz);
    let out = transformGeometry(g, M);
    if (p.flat ?? true) out = flatShade(out);
    const key = j * GLOWS.length + GLOWS.indexOf(p.glow ?? 'none');
    if (!this.power.has(key)) this.power.set(key, p.glow && p.glow !== 'none' ? (p.power ?? 1) : 0);
    const list = this.parts.get(key);
    if (list) list.push(out);
    else this.parts.set(key, [out]);
    return this;
  }

  box(j: number, hex: string, p: Place): this {
    return this.geo(j, box({ size: [1, 1, 1], color: lin4(hex) }), p);
  }

  ball(j: number, hex: string, p: Place, detail = 1): this {
    return this.geo(j, icosphere({ radius: 0.5, subdivisions: detail, color: lin4(hex) }), p);
  }

  /** A cylinder or cone, height 1 along y; radii are top and bottom (0.5 is a unit diameter). */
  cyl(j: number, hex: string, p: Place, top = 0.5, bottom = 0.5, segments = 8): this {
    return this.geo(
      j,
      cylinder({ radius: [top, bottom], height: 1, segments: [segments, 1], color: lin4(hex) }),
      p,
    );
  }

  /** A ring in the xz plane; radius and tube in model units (before `size`). */
  ring(j: number, hex: string, p: Place, radius: number, tubeR: number, segs = 16): this {
    return this.geo(j, torus({ radius, tube: tubeR, segments: [6, segs], color: lin4(hex) }), p);
  }

  /** A lathe from (radius, y) pairs, bottom to top. */
  lathe(j: number, hex: string, profile: number[], p: Place, segments = 10): this {
    return this.geo(j, lathe(profile, { segments, color: lin4(hex) }), p);
  }

  /** A round tube along a path of x, y, z triples (in model space; `p.at` offsets it). */
  tube(j: number, hex: string, path: number[], radius: number, p: Place, segments = 6): this {
    return this.geo(j, tube(path, { radius, segments, color: lin4(hex) }), p);
  }

  build(): ModelDef {
    const groups: PartGroup[] = [];
    const keys = [...this.parts.keys()].sort((a, b) => a - b);
    for (const key of keys) {
      groups.push({
        joint: Math.floor(key / GLOWS.length),
        glow: GLOWS[key % GLOWS.length]!,
        power: this.power.get(key) ?? 0,
        geometry: mergeGeometry(...this.parts.get(key)!),
      });
    }
    return { joints: this.joints, groups };
  }
}

/** A model's rest-pose extent: feet to crown, and its half-widths. */
export interface ModelExtent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Largest horizontal distance of any vertex from the model's origin. */
  radius: number;
  triangles: number;
}

/** Measure a model in its rest pose (build time and tests only). */
export function measure(def: ModelDef): ModelExtent {
  const e: ModelExtent = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
    radius: 0,
    triangles: 0,
  };
  for (const g of def.groups) {
    const v = g.geometry.vertices;
    for (let i = 0; i < v.length; i += GEOMETRY_FLOATS) {
      const x = v[i]!;
      const y = v[i + 1]!;
      const z = v[i + 2]!;
      e.minX = Math.min(e.minX, x);
      e.maxX = Math.max(e.maxX, x);
      e.minY = Math.min(e.minY, y);
      e.maxY = Math.max(e.maxY, y);
      e.minZ = Math.min(e.minZ, z);
      e.maxZ = Math.max(e.maxZ, z);
      e.radius = Math.max(e.radius, Math.hypot(x, z));
    }
    e.triangles += g.geometry.indices.length / 3;
  }
  return e;
}
