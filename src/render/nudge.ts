/**
 * fix29b (panel23e-a F10: "the three heroes are stacked in one corner and Hesper is hidden behind
 * Wren"): two units on orthogonal neighbour tiles stand side by side on screen, half a column
 * apart, and the one in front covered a good part of the one behind. Occlusion leaves that pair
 * solid on purpose (readable1: ghosting the front one for a robe's edge made her all but
 * invisible), so instead each model steps a little apart along the screen's across axis, inside
 * its own tile, and its pick box and plate go with it.
 *
 * The camera's yaw is fixed at π/4, so screen-across is u = (X − Z)/√2 (occlusion.ts). A nudge
 * `n` moves the model by (n/√2, 0, −n/√2) in world space, which is n along u.
 *
 *   nudgeGoal(units, i)   pure: the across offset unit i wants, world units
 *   stepNudges(units, dt) eases every unit's `nudge` toward its goal (no allocation)
 *   nudgeX(n), nudgeZ(n)  the world offset of a nudge
 */
import type { UnitView } from './model';

/** How far a unit steps aside from one neighbour, world units (a tile is 1; a body ~0.7). */
export const NUDGE = 0.13;
/** Ease rate, per second. */
const RATE = 8;

const standing = (u: UnitView): boolean => !u.gone && u.alpha >= 0.3 && u.size === 1;

/** The across offset unit `i` wants: away from each orthogonal neighbour, at most one NUDGE. */
export function nudgeGoal(units: readonly UnitView[], i: number): number {
  const u = units[i]!;
  if (!standing(u)) return 0;
  const ux = Math.round(u.x);
  const uy = Math.round(u.y);
  let push = 0;
  for (let j = 0; j < units.length; j++) {
    if (j === i) continue;
    const o = units[j]!;
    if (!standing(o)) continue;
    const dx = Math.round(o.x) - ux;
    const dy = Math.round(o.y) - uy;
    if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
    // The neighbour's across position relative to ours: (dx − dy) is ±1. Step the other way.
    push -= dx - dy;
  }
  return Math.max(-1, Math.min(1, push)) * NUDGE;
}

/** Ease every unit's `nudge` toward its goal. */
export function stepNudges(units: readonly UnitView[], dt: number): void {
  const step = Math.min(1, dt * RATE);
  for (let i = 0; i < units.length; i++) {
    const u = units[i]!;
    const g = nudgeGoal(units, i);
    u.nudge += (g - u.nudge) * step;
    if (Math.abs(g - u.nudge) < 1e-4) u.nudge = g;
  }
}

export const nudgeX = (n: number): number => n * Math.SQRT1_2;
export const nudgeZ = (n: number): number => -n * Math.SQRT1_2;
