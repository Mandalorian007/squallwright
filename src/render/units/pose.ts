/**
 * The per-kind animation interface. A kind's `animate` reads the unit's clocks and writes each
 * joint's local offset, rotation and scale into a reused Float32Array, plus a glow multiplier
 * per glow kind. Transforms only: no allocation, no geometry change.
 */

/** Floats per joint in a pose: offset x, y, z, pitch, yaw, roll, scale x, y, z. */
export const POSE_FLOATS = 9;

/** What an animator may read. All plain numbers, written by the runtime each frame. */
export interface AnimIn {
  /** Animation seconds; stops while frozen. */
  t: number;
  /** Per-unit offset in radians, so two beetles never breathe in step. */
  phase: number;
  /** 0 standing, 1 full walk (eased). */
  gait: number;
  /** Walk cycle phase in radians. */
  stride: number;
  /** Act progress 0..1, or -1 when not acting. */
  act: number;
  /** Hit progress 0..1, or -1. */
  hit: number;
  /** Siphon charge 0..2 (fed), eased. */
  charge: number;
  /** 0..1 blend toward the mired pose. */
  mired: number;
  /** 0..1 blend toward the wounded look (hp × 2 ≤ maxHp; the region bosses use it). */
  wounded: number;
  /** Shared seconds, the same for every unit (stops for a frozen one): for moving in step. */
  world: number;
  /** Motion scale: 1, or 0 under reduced motion (game/a11y). Scales shared sways. */
  motion: number;
}

export interface AnimOut {
  /** joints × POSE_FLOATS */
  pose: Float32Array;
  /** Glow multipliers for none, charge, eye, rime (index as GLOWS). */
  glow: Float32Array;
}

export type Animator = (a: AnimIn, out: AnimOut) => void;

export function resetPose(pose: Float32Array): void {
  for (let i = 0; i < pose.length; i += POSE_FLOATS) {
    pose[i] = 0;
    pose[i + 1] = 0;
    pose[i + 2] = 0;
    pose[i + 3] = 0;
    pose[i + 4] = 0;
    pose[i + 5] = 0;
    pose[i + 6] = 1;
    pose[i + 7] = 1;
    pose[i + 8] = 1;
  }
}

/** Add to a joint's offset and rotation. */
export function nudge(
  pose: Float32Array,
  j: number,
  ox: number,
  oy: number,
  oz: number,
  pitch = 0,
  yaw = 0,
  roll = 0,
): void {
  const o = j * POSE_FLOATS;
  pose[o] = pose[o]! + ox;
  pose[o + 1] = pose[o + 1]! + oy;
  pose[o + 2] = pose[o + 2]! + oz;
  pose[o + 3] = pose[o + 3]! + pitch;
  pose[o + 4] = pose[o + 4]! + yaw;
  pose[o + 5] = pose[o + 5]! + roll;
}

/** Multiply a joint's scale. */
export function squash(pose: Float32Array, j: number, sx: number, sy: number, sz: number): void {
  const o = j * POSE_FLOATS;
  pose[o + 6] = pose[o + 6]! * sx;
  pose[o + 7] = pose[o + 7]! * sy;
  pose[o + 8] = pose[o + 8]! * sz;
}

export const smooth = (e0: number, e1: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return k * k * (3 - 2 * k);
};

/** Act curve, wind-up part: rises to 1 by 35 %, gone by 50 %. 0 when not acting. */
export const windup = (k: number): number =>
  k < 0 ? 0 : smooth(0, 0.35, k) * (1 - smooth(0.35, 0.5, k));

/** Act curve, release part: snaps in at 35–50 %, holds, eases out by the end. */
export const release = (k: number): number =>
  k < 0 ? 0 : smooth(0.35, 0.5, k) * (1 - smooth(0.72, 1, k));

/** Hit curve: an instant jolt that settles. */
export const jolt = (k: number): number => (k < 0 ? 0 : (1 - k) * (1 - k));
