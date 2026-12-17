/**
 * Do two wrights on tiles `a` and `b` hide each other on screen (readable1, launch critic: the
 * default deploy put Osric straight in front of Wren, so the occlusion pass ghosted him and he
 * all but vanished)?
 *
 * The same analytic screen rects as the occlusion pass (occlusion.ts): the camera's yaw is a
 * fixed π/4, so a tile's column on screen is x − y and its depth x + y. A wright is the
 * stand-in box (r 0.3, 1.15 tall). The share of the rear wright's rect the front one covers is
 * taken at the pitch the camera shows (integrate-wave2, D-031): phone portrait runs up to 62°,
 * where a wright one row behind another stands clear of it (cover 0.03), so a warning judged at
 * landscape's 30° would call a portrait board stacked when it is not. Without a pitch, the worst
 * of landscape's 30° to 45° (the old, orientation-blind rule, kept for tests and callers).
 *
 * Pure, for tests and for any placement rule that wants it.
 */
import type { Coord } from '../rules/types';

const R = 0.3;
const H = 1.15;
const PITCHES = [Math.PI / 6, (37.5 * Math.PI) / 180, Math.PI / 4];

/** A real stack: the front wright covers this much of the rear one (side by side is ~0.13). */
export const STACK_COVER = 0.25;

function rect(c: Coord, pitch: number, out: number[]): void {
  const u = (c.x - c.y) * Math.SQRT1_2;
  const d = (c.x + c.y) * Math.SQRT1_2;
  const w = R * Math.SQRT2;
  const s = Math.sin(pitch);
  const k = Math.cos(pitch);
  out[0] = u - w;
  out[1] = u + w;
  out[2] = -(d + w) * s;
  out[3] = H * k - (d - w) * s;
}

const ra = [0, 0, 0, 0];
const rb = [0, 0, 0, 0];

const ONE = [0];

/**
 * The most of the rear wright's screen rect the front one covers: at `pitch` (radians) when it
 * is given, else over landscape's pitches.
 */
export function wrightCover(a: Coord, b: Coord, pitch?: number): number {
  if (a.x === b.x && a.y === b.y) return 1;
  const [front, rear] = a.x + a.y >= b.x + b.y ? [a, b] : [b, a];
  let pitches = PITCHES;
  if (pitch !== undefined && Number.isFinite(pitch)) {
    ONE[0] = pitch;
    pitches = ONE;
  }
  let most = 0;
  for (const p of pitches) {
    rect(front, p, ra);
    rect(rear, p, rb);
    const w = Math.min(ra[1]!, rb[1]!) - Math.max(ra[0]!, rb[0]!);
    const h = Math.min(ra[3]!, rb[3]!) - Math.max(ra[2]!, rb[2]!);
    if (w <= 0 || h <= 0) continue;
    most = Math.max(most, (w * h) / ((rb[1]! - rb[0]!) * (rb[3]! - rb[2]!)));
  }
  return most;
}

/** Whether two wrights on these tiles stack at `pitch` (else landscape's): one hides most of the other. */
export function wrightsStack(a: Coord, b: Coord, pitch?: number): boolean {
  return wrightCover(a, b, pitch) >= STACK_COVER;
}
