/**
 * `Batch`: one instance list of unit cubes that fx refills every frame. Everything fx draws by
 * hand (sparks, arcs, puffs, films, shells, fog) goes through three of these: glow (opaque,
 * emissive: charge), soft (alpha-blended, matte) and sheen (alpha-blended, glossy: wet and ice).
 *
 * No allocation per instance (perf lane: `seg` and `Math.hypot` were 16 KB a frame). Callers
 * write the next instance into the scratch `v` and call `box()` or `seg()` with no arguments,
 * so no double is boxed across a call. The batch writes the 3×4 matrix and the tint straight
 * into the list's CPU copies (the engine's documented `matrices` / `params` + `touch` path):
 * no `Transform` rotation, so no `Math.hypot`, which allocates on every call.
 *
 * Scratch layout (`v`):
 * - box: 0-2 centre, 3-5 size, 6-9 rgba, 10 emissive, 11 yaw (radians about y);
 * - seg: 0-2 end a, 3-5 end b, 6-9 rgba, 10 emissive, 11 thickness.
 */
import {
  type Frame,
  INSTANCE_PARAM_FLOATS,
  type InstanceList,
  type InstanceParams,
  type Material,
  type Mesh,
  type Renderer,
  Transform,
} from '@thunderclap-engine/engine/render';

/** Offsets inside one instance's params (engine `writeInstanceParams`). */
const TINT = 4;
const EMISSIVE = 12;
const SIZE = 14;

export class Batch {
  readonly list: InstanceList;
  /** The next instance (layout above). Write it, then call `box()` or `seg()`. */
  readonly v = new Float64Array(12);
  /** Never changed after construction: `set` copies its cached identity matrix. */
  private readonly ident = new Transform();
  private readonly params: InstanceParams;

  constructor(renderer: Renderer, mesh: Mesh, material: Material, capacity: number) {
    this.list = renderer.createInstanceList(mesh, material, capacity);
    this.list.castShadow = false;
    this.params = { emissive: 0, castShadow: false, receiveShadow: false };
    // Prime the transform's cached world matrix, so `set` never recomputes it.
    void this.ident.world;
  }

  get count(): number {
    return this.list.count;
  }

  get full(): boolean {
    return this.list.count >= this.list.capacity;
  }

  begin(): void {
    this.list.clear();
  }

  /** Append an instance and write its matrix from the 9 basis terms and `v[0..2]`'s centre. */
  private put(
    m0: number,
    m1: number,
    m2: number,
    m4: number,
    m5: number,
    m6: number,
    m8: number,
    m9: number,
    m10: number,
    tx: number,
    ty: number,
    tz: number,
    sx: number,
    sy: number,
  ): void {
    const L = this.list;
    const i = L.count;
    L.set(i, this.ident, this.params);
    const m = L.matrices;
    const o = i * 12;
    m[o] = m0;
    m[o + 1] = m1;
    m[o + 2] = m2;
    m[o + 3] = tx;
    m[o + 4] = m4;
    m[o + 5] = m5;
    m[o + 6] = m6;
    m[o + 7] = ty;
    m[o + 8] = m8;
    m[o + 9] = m9;
    m[o + 10] = m10;
    m[o + 11] = tz;
    const v = this.v;
    const p = L.params;
    const q = i * INSTANCE_PARAM_FLOATS;
    p[q + TINT] = v[6]!;
    p[q + TINT + 1] = v[7]!;
    p[q + TINT + 2] = v[8]!;
    p[q + TINT + 3] = v[9]!;
    p[q + EMISSIVE] = v[10]!;
    p[q + SIZE] = sx;
    p[q + SIZE + 1] = sy;
  }

  /** A box centred at `v[0..2]`, sized `v[3..5]`, turned `v[11]` radians about y. */
  box(): void {
    if (this.full) return;
    const v = this.v;
    const sx = v[3]!;
    const sy = v[4]!;
    const sz = v[5]!;
    const yaw = v[11]!;
    if (yaw === 0) {
      this.put(sx, 0, 0, 0, sy, 0, 0, 0, sz, v[0]!, v[1]!, v[2]!, sx, sy);
      return;
    }
    // Rotation about y: [c 0 s; 0 1 0; -s 0 c], times the scale on the columns.
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    this.put(c * sx, 0, s * sz, 0, sy, 0, -s * sx, 0, c * sz, v[0]!, v[1]!, v[2]!, sx, sy);
  }

  /** A thin box from `v[0..2]` to `v[3..5]`, `v[11]` across. */
  seg(): void {
    if (this.full) return;
    const v = this.v;
    const ax = v[0]!;
    const ay = v[1]!;
    const az = v[2]!;
    const dx = v[3]! - ax;
    const dy = v[4]! - ay;
    const dz = v[5]! - az;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 1e-5) return;
    const thick = v[11]!;
    // Local x runs along the segment; y and z are any unit pair across it (the cross section is
    // square, so its roll does not show).
    const ux = dx / len;
    const uy = dy / len;
    const uz = dz / len;
    // p = normalize(u × helper), helper = world y unless u is nearly vertical (then world x).
    let px: number;
    let py: number;
    let pz: number;
    if (uy * uy < 0.81) {
      // u × (0,1,0) = (-uz, 0, ux)
      const k = 1 / Math.sqrt(uz * uz + ux * ux);
      px = -uz * k;
      py = 0;
      pz = ux * k;
    } else {
      // u × (1,0,0) = (0, uz, -uy)
      const k = 1 / Math.sqrt(uz * uz + uy * uy);
      px = 0;
      py = uz * k;
      pz = -uy * k;
    }
    // w = u × p (unit, since u ⟂ p).
    const wx = uy * pz - uz * py;
    const wy = uz * px - ux * pz;
    const wz = ux * py - uy * px;
    const l = len + thick * 0.5;
    // Columns: u·l, w·thick (local y), p·thick (local z).
    this.put(
      ux * l,
      wx * thick,
      px * thick,
      uy * l,
      wy * thick,
      py * thick,
      uz * l,
      wz * thick,
      pz * thick,
      ax + dx / 2,
      ay + dy / 2,
      az + dz / 2,
      l,
      thick,
    );
  }

  draw(frame: Frame): void {
    if (this.list.count > 0) frame.list(this.list);
  }

  destroy(): void {
    this.list.destroy();
  }
}
