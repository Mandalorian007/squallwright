/**
 * Forgiving taps (tap4): pure screen-space picking math, no DOM, no engine.
 *
 * The board's ray pick (src/render/index.ts) says what is exactly under the finger. When that
 * is a bare tile, the sea or nothing, the tap may still have been meant for something close by:
 * a lit tile (a move or an ability target) or a unit. `TapTargets` holds those as screen shapes
 * (a tile's top diamond, a unit's upright body box) and `best` returns the one the tap meant:
 *
 *   - a tap inside a unit's body box picks that unit, wherever its tile is;
 *   - otherwise the nearest target whose edge is within the snap radius (about 22 CSS px, half
 *     a thumb), but a tap well inside a bare tile is that tile (`bareDepth`): only a tap on the
 *     outer part of a bare tile, or off the board, snaps across;
 *   - at the same distance (both under the finger), the higher priority wins.
 *
 * Buffers are preallocated: filling and querying allocate nothing.
 */

/** Snap radius, CSS px: half a 44 px thumb target. */
export const SNAP_RADIUS = 22;
/**
 * How deep inside a bare tile a tap may land and still snap to a neighbour: 0 at the tile's
 * centre, 1 on its edge. Past this the tile under the finger is what was meant.
 */
export const BARE_SNAP_DEPTH = 0.5;

const KIND_DIAMOND = 0;
const KIND_RECT = 1;

/**
 * Distance (CSS px) from (px, py) to a diamond centred at (cx, cy) with half-width `hw` and
 * half-height `hh`; 0 inside it.
 */
export function diamondDist(
  px: number,
  py: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
): number {
  const dx = Math.abs(px - cx);
  const dy = Math.abs(py - cy);
  if (hw <= 0 || hh <= 0) return Math.sqrt(dx * dx + dy * dy);
  if (dx / hw + dy / hh <= 1) return 0;
  // Nearest point on the edge from (hw, 0) to (0, hh), in the folded first quadrant.
  const ex = -hw;
  const ey = hh;
  const len2 = ex * ex + ey * ey;
  let t = ((dx - hw) * ex + dy * ey) / len2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const qx = dx - (hw + ex * t);
  const qy = dy - ey * t;
  return Math.sqrt(qx * qx + qy * qy);
}

/** How deep (px, py) sits in the diamond: 0 at its centre, 1 on its edge, more outside. */
export function diamondDepth(
  px: number,
  py: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
): number {
  if (hw <= 0 || hh <= 0) return 1;
  return Math.abs(px - cx) / hw + Math.abs(py - cy) / hh;
}

/** Distance (CSS px) from (px, py) to the box [x0, x1] × [y0, y1]; 0 inside it. */
export function rectDist(
  px: number,
  py: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number {
  const dx = px < x0 ? x0 - px : px > x1 ? px - x1 : 0;
  const dy = py < y0 ? y0 - py : py > y1 ? py - y1 : 0;
  return Math.sqrt(dx * dx + dy * dy);
}

/** The tap's candidate targets on screen, refilled per tap. */
export class TapTargets {
  n = 0;
  private readonly kind: Uint8Array;
  private readonly prio: Int8Array;
  /** Caller ids (a unit's index, or a tile's y * w + x). */
  readonly id: Int32Array;
  /** Diamond: cx, cy, hw, hh. Rect: x0, y0, x1, y1. */
  private readonly g: Float64Array;
  /** The distance of the last `best` pick, CSS px. */
  dist = 0;

  constructor(readonly capacity = 256) {
    this.kind = new Uint8Array(capacity);
    this.prio = new Int8Array(capacity);
    this.id = new Int32Array(capacity);
    this.g = new Float64Array(capacity * 4);
  }

  clear(): void {
    this.n = 0;
  }

  /** A tile's top diamond. */
  diamond(id: number, prio: number, cx: number, cy: number, hw: number, hh: number): void {
    this.put(KIND_DIAMOND, id, prio, cx, cy, hw, hh);
  }

  /** A unit's upright body box. */
  rect(id: number, prio: number, x0: number, y0: number, x1: number, y1: number): void {
    this.put(KIND_RECT, id, prio, x0, y0, x1, y1);
  }

  private put(k: number, id: number, prio: number, a: number, b: number, c: number, d: number) {
    if (this.n >= this.capacity) return;
    const i = this.n++;
    this.kind[i] = k;
    this.prio[i] = prio;
    this.id[i] = id;
    const g = this.g;
    g[i * 4] = a;
    g[i * 4 + 1] = b;
    g[i * 4 + 2] = c;
    g[i * 4 + 3] = d;
  }

  /** Distance from (px, py) to target `i`, CSS px. */
  distTo(i: number, px: number, py: number): number {
    const g = this.g;
    const o = i * 4;
    return this.kind[i] === KIND_DIAMOND
      ? diamondDist(px, py, g[o]!, g[o + 1]!, g[o + 2]!, g[o + 3]!)
      : rectDist(px, py, g[o]!, g[o + 1]!, g[o + 2]!, g[o + 3]!);
  }

  /**
   * The index of the target the tap at (px, py) meant, or -1. `radius` is the snap reach for a
   * near miss; `direct` false allows only a hit (distance 0), as when the tap sits well inside
   * a bare tile. Nearest first; equal distances go to the higher priority, then the first added.
   */
  best(px: number, py: number, radius: number, direct = true): number {
    let bi = -1;
    let bd = Infinity;
    let bp = -128;
    const reach = direct ? radius : 0;
    for (let i = 0; i < this.n; i++) {
      const d = this.distTo(i, px, py);
      if (d > reach) continue;
      const p = this.prio[i]!;
      if (d < bd - 1e-6 || (Math.abs(d - bd) <= 1e-6 && p > bp)) {
        bi = i;
        bd = d;
        bp = p;
      }
    }
    this.dist = bi >= 0 ? bd : 0;
    return bi;
  }
}
