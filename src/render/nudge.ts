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
 * hero30 (panel23f-b issue 2: "heroes nudge apart from each other at rest, but not from enemies
 * and houses", and a hero between two neighbours did not move at all): the step is longer (as far
 * as a body can go and stay on its own tile), and a house, a rock or a hill on a neighbour tile
 * counts as a neighbour too. A prop cannot step, so the unit beside it does. Between two
 * neighbours on opposite sides the pushes cancel and the unit stays centred, while both of its
 * neighbours step away from it.
 *
 *   nudgeGoal(units, i, solid)   pure: the across offset unit i wants, world units
 *   stepNudges(units, dt, solid) eases every unit's `nudge` toward its goal (no allocation)
 *   nudgeX(n), nudgeZ(n)  the world offset of a nudge
 *   crowdScale(u)         the draw scale of a unit in company (1 alone)
 */
import type { UnitView } from './model';

/** How far a unit steps aside from one neighbour, world units (a tile is 1; a body ~0.7). */
export const NUDGE = 0.19;

/** Is the tile at (x, y) a standing prop (a house, a rock, a hill)? Off the board: no. */
export type Solid = (x: number, y: number) => boolean;
/** Ease rate, per second. */
const RATE = 8;

const standing = (u: UnitView): boolean => !u.gone && u.alpha >= 0.3 && u.size === 1;

/** Most units the solver tracks (the board holds far fewer). */
const MAX = 64;
/** Sweeps of the solver: a row of eight settles well inside this. */
const SWEEPS = 12;
const goal = new Float64Array(MAX);
const next = new Float64Array(MAX);
const tx = new Int16Array(MAX);
const ty = new Int16Array(MAX);
const ok = new Uint8Array(MAX);
/** 1 for a unit with a unit or a prop on a neighbour tile. */
const tight = new Uint8Array(MAX);
/**
 * How much smaller a unit with a neighbour draws (hero30). The models are sized to fill a lone
 * tile (legible18), which is wider than the half column two neighbours stand apart; in company
 * each gives up a little size, and gets it back when it stands alone again.
 */
export const CROWD_SHRINK = 0.12;

/**
 * Every unit's goal, into `goal`. Each pair of neighbours wants to stand two NUDGEs further apart
 * across the screen than their tiles put them, and a unit beside a prop wants one NUDGE more; no
 * unit leaves its tile (±NUDGE). Solved by a few averaging sweeps from rest, so the answer
 * depends only on where things stand: a pair steps a full NUDGE each way, the middle of three
 * stays put, and a row of four ends up evenly spaced, the inner two a third of a step out.
 */
function solve(units: readonly UnitView[], solid?: Solid): void {
  const n = Math.min(units.length, MAX);
  for (let i = 0; i < n; i++) {
    const u = units[i]!;
    ok[i] = standing(u) ? 1 : 0;
    tx[i] = Math.round(u.x);
    ty[i] = Math.round(u.y);
    goal[i] = 0;
    tight[i] = 0;
  }
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    for (let i = 0; i < n; i++) {
      next[i] = 0;
      if (!ok[i]) continue;
      let sum = 0;
      let count = 0;
      for (let j = 0; j < n; j++) {
        if (j === i || !ok[j]) continue;
        const dx = tx[j]! - tx[i]!;
        const dy = ty[j]! - ty[i]!;
        if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
        // The neighbour's across side is (dx − dy) = ±1; stand 2 NUDGE the other way from it.
        sum += goal[j]! - (dx - dy) * 2 * NUDGE;
        count++;
      }
      if (solid) {
        const x = tx[i]!;
        const y = ty[i]!;
        // A prop does not step: stand one NUDGE off its side.
        if (solid(x + 1, y)) {
          sum -= NUDGE;
          count++;
        }
        if (solid(x, y - 1)) {
          sum -= NUDGE;
          count++;
        }
        if (solid(x - 1, y)) {
          sum += NUDGE;
          count++;
        }
        if (solid(x, y + 1)) {
          sum += NUDGE;
          count++;
        }
      }
      if (count > 0) {
        next[i] = Math.max(-NUDGE, Math.min(NUDGE, sum / count));
        tight[i] = 1;
      }
    }
    for (let i = 0; i < n; i++) goal[i] = next[i]!;
  }
}

/** The across offset unit `i` wants (see `solve`). */
export function nudgeGoal(units: readonly UnitView[], i: number, solid?: Solid): number {
  solve(units, solid);
  const g = i < MAX ? goal[i]! : 0;
  return Math.abs(g) < 1e-6 ? 0 : g;
}

/** Ease every unit's `nudge` toward its goal. */
export function stepNudges(units: readonly UnitView[], dt: number, solid?: Solid): void {
  const step = Math.min(1, dt * RATE);
  solve(units, solid);
  for (let i = 0; i < units.length; i++) {
    const u = units[i]!;
    const g = i < MAX ? goal[i]! : 0;
    u.nudge += (g - u.nudge) * step;
    if (Math.abs(g - u.nudge) < 1e-4) u.nudge = g;
    const c = i < MAX ? tight[i]! : 0;
    u.crowd += (c - u.crowd) * step;
    if (Math.abs(c - u.crowd) < 1e-3) u.crowd = c;
  }
}

export const nudgeX = (n: number): number => n * Math.SQRT1_2;
export const nudgeZ = (n: number): number => -n * Math.SQRT1_2;

/** The draw scale of a unit: 1 alone, a little less with a neighbour (eased by `stepNudges`). */
export const crowdScale = (u: UnitView): number => 1 - CROWD_SHRINK * u.crowd;
