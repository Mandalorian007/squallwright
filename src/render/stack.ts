/**
 * Do two wrights on tiles `a` and `b` hide each other on screen (readable1, launch critic: the
 * default deploy put Osric straight in front of Wren, so the occlusion pass ghosted him and he
 * all but vanished)?
 *
 * The same analytic screen rects as the occlusion pass (occlusion.ts): the camera's yaw is a
 * fixed π/4, so a tile's column on screen is x − y and its depth x + y. A wright is the
 * stand-in box (r 0.3, 1.15 tall). The share of the rear wright's rect the front one covers is
 * taken at the steepest of the camera's pitches (30° landscape to 45° portrait).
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

/** The most of the rear wright's screen rect the front one covers, over the camera's pitches. */
export function wrightCover(a: Coord, b: Coord): number {
  if (a.x === b.x && a.y === b.y) return 1;
  const [front, rear] = a.x + a.y >= b.x + b.y ? [a, b] : [b, a];
  let most = 0;
  for (const p of PITCHES) {
    rect(front, p, ra);
    rect(rear, p, rb);
    const w = Math.min(ra[1]!, rb[1]!) - Math.max(ra[0]!, rb[0]!);
    const h = Math.min(ra[3]!, rb[3]!) - Math.max(ra[2]!, rb[2]!);
    if (w <= 0 || h <= 0) continue;
    most = Math.max(most, (w * h) / ((rb[1]! - rb[0]!) * (rb[3]! - rb[2]!)));
  }
  return most;
}

/** Whether two wrights on these tiles stack: one would hide most of the other. */
export function wrightsStack(a: Coord, b: Coord): boolean {
  return wrightCover(a, b) >= STACK_COVER;
}
