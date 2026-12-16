/**
 * 3×4 row-major affine matrices (the engine's instance and `transformGeometry` format):
 * `[r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz]`. Everything writes into a caller's array,
 * so the per-frame posing allocates nothing.
 *
 * Rotation order is R = Ry(yaw) · Rx(pitch) · Rz(roll). A model faces +z with its feet at y 0;
 * a positive pitch tips +y toward +z (leans forward), a positive yaw turns +z toward +x.
 */

export type Affine = Float32Array;

export const AFFINE_FLOATS = 12;

export function affine(): Affine {
  const m = new Float32Array(AFFINE_FLOATS);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  return m;
}

/** Scale, then rotate (pitch, yaw, roll), then translate. */
export function trs(
  out: Affine,
  x: number,
  y: number,
  z: number,
  pitch = 0,
  yaw = 0,
  roll = 0,
  sx = 1,
  sy = sx,
  sz = sx,
  o = 0,
): Affine {
  const cx = Math.cos(pitch);
  const snx = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sny = Math.sin(yaw);
  const cz = Math.cos(roll);
  const snz = Math.sin(roll);
  out[o] = (cy * cz + sny * snx * snz) * sx;
  out[o + 1] = (-cy * snz + sny * snx * cz) * sy;
  out[o + 2] = sny * cx * sz;
  out[o + 3] = x;
  out[o + 4] = cx * snz * sx;
  out[o + 5] = cx * cz * sy;
  out[o + 6] = -snx * sz;
  out[o + 7] = y;
  out[o + 8] = (-sny * cz + cy * snx * snz) * sx;
  out[o + 9] = (sny * snz + cy * snx * cz) * sy;
  out[o + 10] = cy * cx * sz;
  out[o + 11] = z;
  return out;
}

/**
 * A joint's local matrix: rotate and scale about `pivot`, then move by the offset.
 * L = T(pivot + off) · R · S · T(-pivot).
 */
export function pivotTrs(
  out: Affine,
  px: number,
  py: number,
  pz: number,
  ox: number,
  oy: number,
  oz: number,
  pitch: number,
  yaw: number,
  roll: number,
  sx: number,
  sy: number,
  sz: number,
): Affine {
  trs(out, 0, 0, 0, pitch, yaw, roll, sx, sy, sz);
  out[3] = px + ox - (out[0]! * px + out[1]! * py + out[2]! * pz);
  out[7] = py + oy - (out[4]! * px + out[5]! * py + out[6]! * pz);
  out[11] = pz + oz - (out[8]! * px + out[9]! * py + out[10]! * pz);
  return out;
}

/**
 * `pivotTrs` for the per-frame path: the pivot is read from `pivot` (x, y, z) and the offset,
 * rotation and scale from nine floats of `pose` at `o`. Only arrays and integers cross the call,
 * so nothing is boxed however the engine chooses to inline it.
 */
export function jointLocal(
  out: Affine,
  pivot: readonly number[],
  pose: Float32Array,
  o: number,
): Affine {
  const cx = Math.cos(pose[o + 3]!);
  const snx = Math.sin(pose[o + 3]!);
  const cy = Math.cos(pose[o + 4]!);
  const sny = Math.sin(pose[o + 4]!);
  const cz = Math.cos(pose[o + 5]!);
  const snz = Math.sin(pose[o + 5]!);
  const sx = pose[o + 6]!;
  const sy = pose[o + 7]!;
  const sz = pose[o + 8]!;
  const px = pivot[0]!;
  const py = pivot[1]!;
  const pz = pivot[2]!;
  const m0 = (cy * cz + sny * snx * snz) * sx;
  const m1 = (-cy * snz + sny * snx * cz) * sy;
  const m2 = sny * cx * sz;
  const m4 = cx * snz * sx;
  const m5 = cx * cz * sy;
  const m6 = -snx * sz;
  const m8 = (-sny * cz + cy * snx * snz) * sx;
  const m9 = (sny * snz + cy * snx * cz) * sy;
  const m10 = cy * cx * sz;
  out[0] = m0;
  out[1] = m1;
  out[2] = m2;
  out[3] = px + pose[o]! - (m0 * px + m1 * py + m2 * pz);
  out[4] = m4;
  out[5] = m5;
  out[6] = m6;
  out[7] = py + pose[o + 1]! - (m4 * px + m5 * py + m6 * pz);
  out[8] = m8;
  out[9] = m9;
  out[10] = m10;
  out[11] = pz + pose[o + 2]! - (m8 * px + m9 * py + m10 * pz);
  return out;
}

/**
 * `trs` for the per-frame path, its nine arguments read from `p`: x, y, z, pitch, yaw, roll,
 * scale x, y, z.
 */
export function trsFrom(out: Affine, p: Float64Array): Affine {
  const cx = Math.cos(p[3]!);
  const snx = Math.sin(p[3]!);
  const cy = Math.cos(p[4]!);
  const sny = Math.sin(p[4]!);
  const cz = Math.cos(p[5]!);
  const snz = Math.sin(p[5]!);
  const sx = p[6]!;
  const sy = p[7]!;
  const sz = p[8]!;
  out[0] = (cy * cz + sny * snx * snz) * sx;
  out[1] = (-cy * snz + sny * snx * cz) * sy;
  out[2] = sny * cx * sz;
  out[3] = p[0]!;
  out[4] = cx * snz * sx;
  out[5] = cx * cz * sy;
  out[6] = -snx * sz;
  out[7] = p[1]!;
  out[8] = (-sny * cz + cy * snx * snz) * sx;
  out[9] = (sny * snz + cy * snx * cz) * sy;
  out[10] = cy * cx * sz;
  out[11] = p[2]!;
  return out;
}

/** out = a · b (b applied first). `out` may alias neither input. `oo` offsets `out`. */
export function mul(out: Float32Array, a: Float32Array, b: Float32Array, oo = 0): Float32Array {
  const a00 = a[0]!;
  const a01 = a[1]!;
  const a02 = a[2]!;
  const a10 = a[4]!;
  const a11 = a[5]!;
  const a12 = a[6]!;
  const a20 = a[8]!;
  const a21 = a[9]!;
  const a22 = a[10]!;
  for (let c = 0; c < 4; c++) {
    const b0 = b[c]!;
    const b1 = b[4 + c]!;
    const b2 = b[8 + c]!;
    out[oo + c] = a00 * b0 + a01 * b1 + a02 * b2;
    out[oo + 4 + c] = a10 * b0 + a11 * b1 + a12 * b2;
    out[oo + 8 + c] = a20 * b0 + a21 * b1 + a22 * b2;
  }
  out[oo + 3] = out[oo + 3]! + a[3]!;
  out[oo + 7] = out[oo + 7]! + a[7]!;
  out[oo + 11] = out[oo + 11]! + a[11]!;
  return out;
}

/** Apply `m` to a point, writing x, y, z into `out` at `o`. */
export function apply(
  m: Float32Array,
  x: number,
  y: number,
  z: number,
  out: Float32Array | number[],
  o = 0,
): void {
  out[o] = m[0]! * x + m[1]! * y + m[2]! * z + m[3]!;
  out[o + 1] = m[4]! * x + m[5]! * y + m[6]! * z + m[7]!;
  out[o + 2] = m[8]! * x + m[9]! * y + m[10]! * z + m[11]!;
}
