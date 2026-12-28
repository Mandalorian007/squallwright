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
 * gap33a (Osric still stood flush against a raker beside him, and three or four on touching tiles
 * only half stepped): side-by-side neighbours count double against one straight in front or
 * behind, which stands a row lower on screen and needs the room less; and a unit that could not
 * take its whole step from a side neighbour (the middle of a row, a corner of a block, one between
 * a hero and a house) draws smaller still (`PACK_SHRINK`), so a gap shows between the bodies.
 *
 *   nudgeGoal(units, i, solid)   pure: the across offset unit i wants, world units
 *   stepNudges(units, dt, solid) eases every unit's `nudge` toward its goal (no allocation)
 *   nudgeX(n), nudgeZ(n)  the world offset of a nudge
 *   crowdScale(u)         the draw scale of a unit in company (1 alone)
 */
import type { UnitView } from './model';

/** How far a unit steps aside from one neighbour, world units (a tile is 1; a body ~0.7). */
export const NUDGE = 0.19;

/**
 * daily31: the most two units side by side in one screen row (a column, √2, apart) may close
 * between them, world units. Half a step: their bases and a Drowned's legs still stand clear.
 */
export const ROW_GIVE = NUDGE / 2;
/** Rounds of handing back per sweep. */
const ROW_ROUNDS = 4;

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
/** Each unit's goal without the front-and-behind pairs (the first pass of `solve`). */
const lean = new Float64Array(MAX);
const tx = new Int16Array(MAX);
const ty = new Int16Array(MAX);
const ok = new Uint8Array(MAX);
/** 1 for a unit with a side-by-side neighbour (a unit or a prop) on its left and on its right. */
const boxed = new Uint8Array(MAX);
/** 1 for a unit with a unit or a prop on a neighbour tile, up to 2 for one packed in (`pack`). */
const tight = new Float64Array(MAX);
/**
 * gap33a: how much a side-by-side neighbour counts against one straight in front or behind. Two
 * side by side stand at nearly one height on screen, so only the step across parts them; one in
 * front of another stands a whole row lower.
 */
const SIDE_WEIGHT = 2;
/**
 * How much smaller a unit with a neighbour draws (hero30). The models are sized to fill a lone
 * tile (legible18), which is wider than the half column two neighbours stand apart; in company
 * each gives up a little size, and gets it back when it stands alone again.
 */
export const CROWD_SHRINK = 0.12;
/**
 * gap33a: how much smaller again a packed-in unit draws: one whose side-by-side neighbour and it
 * could step apart by half their two steps or less (three in a row, an L, a block of four, one
 * between a hero and a house). Their tiles leave no more room across, so the bodies give it.
 */
export const PACK_SHRINK = 0.08;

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
    lean[i] = 0;
    tight[i] = 0;
  }
  // gap33a: who stands between two side-by-side neighbours (a block of four, a T, a row). Such a
  // unit has no room across to give the one straight in front of or behind it.
  for (let i = 0; i < n; i++) {
    boxed[i] = 0;
    if (!ok[i]) continue;
    const x = tx[i]!;
    const y = ty[i]!;
    let left = !!solid && (solid(x - 1, y) || solid(x, y + 1));
    let right = !!solid && (solid(x + 1, y) || solid(x, y - 1));
    for (let j = 0; j < n && !(left && right); j++) {
      if (j === i || !ok[j]) continue;
      const dx = tx[j]! - x;
      const dy = ty[j]! - y;
      if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
      if (dx - dy > 0) right = true;
      else left = true;
    }
    if (left && right) boxed[i] = 1;
  }
  // Two passes. The first leaves the front-and-behind pairs out, and shows which way each unit
  // already leans for its side-by-side neighbours and props; the second adds those pairs, each
  // stepping apart the way its two units lean.
  for (let pass = 0; pass < 2; pass++) {
    if (pass === 1) {
      let any = false;
      for (let i = 0; i < n; i++) {
        lean[i] = goal[i]!;
        goal[i] = 0;
        if (ok[i] && !any) any = behindOf(i, n) >= 0;
      }
      if (!any) {
        for (let i = 0; i < n; i++) goal[i] = lean[i]!;
        break;
      }
    }
    sweeps(n, pass === 1, solid);
  }
  pack(n, solid);
}

/**
 * gap33a: mark the packed-in units (`tight` above 1). A pair side by side wants 2 NUDGE more
 * between them than their tiles give; from all of it down to half of it nothing more is needed,
 * and below half the two draw smaller, in full once they gained a quarter or less.
 */
function pack(n: number, solid?: Solid): void {
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue;
    let short = 0;
    for (let j = 0; j < n; j++) {
      if (j === i || !ok[j]) continue;
      const dx = tx[j]! - tx[i]!;
      const dy = ty[j]! - ty[i]!;
      if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
      // What the two gained across: the right one's step less the left one's.
      const gained = (dx - dy) * (goal[j]! - goal[i]!);
      short = Math.max(short, 2 * NUDGE - gained);
    }
    if (solid) {
      const x = tx[i]!;
      const y = ty[i]!;
      // A prop does not step: the unit owes one NUDGE off its side.
      if (solid(x + 1, y) || solid(x, y - 1)) short = Math.max(short, 2 * (NUDGE + goal[i]!));
      if (solid(x - 1, y) || solid(x, y + 1)) short = Math.max(short, 2 * (NUDGE - goal[i]!));
    }
    const k = (short - PACK_FROM * NUDGE) / ((PACK_FULL - PACK_FROM) * NUDGE);
    if (k > 0) tight[i] = 1 + Math.min(1, k);
  }
  // One straight in front of a packed-in unit draws no larger than it (the larger body in front
  // would cover more of the smaller one behind), and the other way about, all down a column.
  for (let round = 0, moved = true; moved && round < 8; round++) {
    moved = false;
    for (let i = 0; i < n; i++) {
      if (!ok[i]) continue;
      const j = behindOf(i, n);
      if (j < 0 || tight[i] === tight[j]) continue;
      const most = Math.max(tight[i]!, tight[j]!);
      tight[i] = most;
      tight[j] = most;
      moved = true;
    }
  }
}
/** The shortfall (in NUDGEs, of the 2 a pair wants) where the extra shrink starts and is whole. */
const PACK_FROM = 0.5;
const PACK_FULL = 1;

/** The index of a standing unit one tile straight behind unit `i` on screen, or −1. */
function behindOf(i: number, n: number): number {
  for (let j = 0; j < n; j++) {
    if (ok[j] && tx[j]! - tx[i]! === -1 && ty[j]! - ty[i]! === -1) return j;
  }
  return -1;
}

function sweeps(n: number, columns: boolean, solid?: Solid): void {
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
        if (dx === dy && (dx === 1 || dx === -1)) {
          // daily31: one straight in front of the other (the same screen column, a row nearer):
          // they step apart, so the body in front, and the plate over its head, stand off the
          // one behind. The one in front goes the way it leans against the other (to the right
          // when neither leans).
          if (!columns || boxed[i]) continue;
          const front = dx > 0 ? j : i;
          const rear = dx > 0 ? i : j;
          const way = lean[front]! - lean[rear]! >= -1e-9 ? 1 : -1;
          sum += goal[j]! + (i === front ? way : -way) * 2 * NUDGE;
          count++;
          continue;
        }
        if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
        // The neighbour's across side is (dx − dy) = ±1; stand 2 NUDGE the other way from it.
        sum += SIDE_WEIGHT * (goal[j]! - (dx - dy) * 2 * NUDGE);
        count += SIDE_WEIGHT;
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
    // daily31: two units a tile apart in one screen row (dx = −dy = ±1) stand a whole column
    // apart, which is room enough, until each is pushed inward by a neighbour on its far side:
    // a beetle then sat on Hesper's base. Together they may close ROW_GIVE of that column and no
    // more; what is over is handed back, half each.
    // A few rounds: in a row of three, handing back to one pair closes the next.
    for (let round = 0; round < ROW_ROUNDS; round++) {
      for (let i = 0; i < n; i++) {
        if (!ok[i]) continue;
        for (let j = 0; j < n; j++) {
          if (!ok[j] || tx[j]! - tx[i]! !== 1 || ty[j]! - ty[i]! !== -1) continue;
          // j stands to the right of i on screen: i's push right and j's push left close the gap.
          const over = next[i]! - next[j]! - ROW_GIVE;
          if (over <= 0) continue;
          next[i] = next[i]! - over / 2;
          next[j] = next[j]! + over / 2;
        }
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

/**
 * The draw scale of a unit: 1 alone, a little less with a neighbour, less again packed in (eased
 * by `stepNudges`; `crowd` runs 0 to 1 for company and on to 2 for packed).
 */
export const crowdScale = (u: UnitView): number =>
  1 - CROWD_SHRINK * Math.min(1, u.crowd) - PACK_SHRINK * Math.max(0, u.crowd - 1);
