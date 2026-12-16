/**
 * The aim zoom's solver (tap4): pure geometry, no DOM, no engine.
 *
 * After a touch select the camera comes in on the wright and every tile lit for her. This
 * finds the largest zoom, up to a cap, and the place on screen, at which
 *
 *   - every lit tile (its top, out to `TILE_INSET` of the way to its corners) is on screen,
 *     inside the screen's padding, and clear of every HUD rect;
 *   - every point that must be seen (aim5: each unit's feet, body and plate, each house, each
 *     tile a Drowned intent hits and its badge, each spawn mark) is on screen, inside the
 *     padding, and clear of every HUD rect. While a wright is picked the player still sees
 *     every threat;
 *   - every other kept point is either off screen or clear of every HUD rect: never half
 *     hidden under a card or a button.
 *
 * Of the placements that fit at the chosen zoom, it takes the one centred in the room the
 * HUD leaves (aim5): the box slides along each axis as far as it can both ways, and sits in
 * the middle, so in portrait the board centres in the gap between the top and bottom HUD.
 *
 * Points are in view space (x right, y up), so a zoom `z` maps them to CSS px as
 * `sx = (vx - left) / u`, `sy = (top - vy) / u` with `u = u0 / z`. The answer is that `left`,
 * `top` and `z`. It runs on a select or an arm, never per frame; its buffers are preallocated.
 */

/** How far out from a lit tile's centre must stay clear, as a share of its half size. */
export const TILE_INSET = 0.45;
/** Clear CSS px round a HUD rect for a unit or house point. */
const KEEP_GAP = 3;
/** Zoom steps the solver tries, from the cap down. */
const Z_STEP = 0.04;
/** Placements tried per axis between the extremes, besides the HUD-edge ones. */
const SAMPLES = 13;
/** CSS px per step when the centring slides the box to find how far it may go (aim5). */
const SLIDE = 2;
/** A centred placement this close (CSS px) to the first fit keeps the first fit. */
const SLIDE_MIN = 1;

export class AimSolver {
  /** Lit tile centres, view space (x, y pairs). */
  private readonly tiles: Float64Array;
  nTiles = 0;
  /** Other points to keep out from under the HUD, view space (x, y pairs). */
  private readonly keep: Float64Array;
  nKeep = 0;
  /** Points that must stay on screen and clear of the HUD (aim5), view space (x, y pairs). */
  private readonly must: Float64Array;
  nMust = 0;
  /** HUD rects, CSS px (x0, y0, x1, y1). */
  private readonly rects: Float64Array;
  nRects = 0;
  /** The aim box, view space: the lit tiles' corners and the heads standing on them. */
  ax0 = Infinity;
  ax1 = -Infinity;
  ay0 = Infinity;
  ay1 = -Infinity;
  /** Result of `solve`: zoom and the view point at the screen's top-left corner. */
  z = 1;
  left = 0;
  top = 0;
  private readonly cx: Float64Array;
  private readonly cy: Float64Array;
  private readonly order: Int32Array;
  private readonly score: Float64Array;

  constructor(capTiles = 128, capKeep = 320, capRects = 48, capMust = 1024) {
    this.tiles = new Float64Array(capTiles * 2);
    this.keep = new Float64Array(capKeep * 2);
    this.must = new Float64Array(capMust * 2);
    this.rects = new Float64Array(capRects * 4);
    const cap = SAMPLES + 2 + capRects * 2;
    this.cx = new Float64Array(cap);
    this.cy = new Float64Array(cap);
    this.order = new Int32Array(cap * cap);
    this.score = new Float64Array(cap * cap);
  }

  begin(): void {
    this.nTiles = 0;
    this.nKeep = 0;
    this.nMust = 0;
    this.ax0 = Infinity;
    this.ax1 = -Infinity;
    this.ay0 = Infinity;
    this.ay1 = -Infinity;
  }

  clearRects(): void {
    this.nRects = 0;
  }

  /** Grow the aim box to hold view point (vx, vy). */
  span(vx: number, vy: number): void {
    if (vx < this.ax0) this.ax0 = vx;
    if (vx > this.ax1) this.ax1 = vx;
    if (vy < this.ay0) this.ay0 = vy;
    if (vy > this.ay1) this.ay1 = vy;
  }

  /** A lit tile's centre (view space). Call `span` for its corners and head too. */
  tile(vx: number, vy: number): void {
    if (this.nTiles * 2 >= this.tiles.length) return;
    this.tiles[this.nTiles * 2] = vx;
    this.tiles[this.nTiles * 2 + 1] = vy;
    this.nTiles++;
  }

  /** A point (view space) that may go off screen but never under the HUD. */
  keepOut(vx: number, vy: number): void {
    if (this.nKeep * 2 >= this.keep.length) return;
    this.keep[this.nKeep * 2] = vx;
    this.keep[this.nKeep * 2 + 1] = vy;
    this.nKeep++;
  }

  /**
   * A point (view space) that must stay on screen and clear of the HUD (aim5): a threat, a
   * unit, a house. It grows the aim box, so the frame holds it.
   */
  mustSee(vx: number, vy: number): void {
    if (this.nMust * 2 >= this.must.length) return;
    this.must[this.nMust * 2] = vx;
    this.must[this.nMust * 2 + 1] = vy;
    this.nMust++;
    this.span(vx, vy);
  }

  /** A HUD rect, CSS px. */
  rect(x: number, y: number, w: number, h: number): void {
    if (w <= 0 || h <= 0 || this.nRects * 4 >= this.rects.length) return;
    const r = this.rects;
    const o = this.nRects * 4;
    r[o] = x;
    r[o + 1] = y;
    r[o + 2] = x + w;
    r[o + 3] = y + h;
    this.nRects++;
  }

  /** Whether any HUD rect, grown by `gx`, `gy`, holds or touches the box round (sx, sy). */
  private covered(sx: number, sy: number, gx: number, gy: number): boolean {
    const r = this.rects;
    for (let i = 0; i < this.nRects; i++) {
      const o = i * 4;
      if (sx + gx > r[o]! && sx - gx < r[o + 2]! && sy + gy > r[o + 1]! && sy - gy < r[o + 3]!) {
        return true;
      }
    }
    return false;
  }

  /**
   * Whether the aim box with its left edge at screen x `bx` and its top at `by` works at
   * `u` view units per px on a `sw`×`sh` screen with `pad` px of margin.
   */
  private fits(
    bx: number,
    by: number,
    u: number,
    sw: number,
    sh: number,
    pad: number,
    hw: number,
    hh: number,
  ): boolean {
    const t = this.tiles;
    for (let i = 0; i < this.nTiles; i++) {
      const sx = bx + (t[i * 2]! - this.ax0) / u;
      const sy = by + (this.ay1 - t[i * 2 + 1]!) / u;
      if (sx - hw < pad || sx + hw > sw - pad || sy - hh < pad || sy + hh > sh - pad) return false;
      if (this.covered(sx, sy, hw, hh)) return false;
    }
    const m = this.must;
    for (let i = 0; i < this.nMust; i++) {
      const sx = bx + (m[i * 2]! - this.ax0) / u;
      const sy = by + (this.ay1 - m[i * 2 + 1]!) / u;
      if (sx < pad || sx > sw - pad || sy < pad || sy > sh - pad) return false;
      if (this.covered(sx, sy, KEEP_GAP, KEEP_GAP)) return false;
    }
    const k = this.keep;
    for (let i = 0; i < this.nKeep; i++) {
      const sx = bx + (k[i * 2]! - this.ax0) / u;
      const sy = by + (this.ay1 - k[i * 2 + 1]!) / u;
      if (sx < 0 || sx > sw || sy < 0 || sy > sh) continue;
      if (this.covered(sx, sy, KEEP_GAP, KEEP_GAP)) return false;
    }
    return true;
  }

  /**
   * Find the largest zoom from `zMax` down to `zMin` that fits, placed as near as it can be to
   * the aim box's centre landing on (idealX, idealY). `u0` is view units per CSS px at zoom 1,
   * and `tileHalfW`, `tileHalfH` a tile's top half size in CSS px at zoom 1. False if none fits
   * (the caller shows the whole board).
   */
  solve(
    u0: number,
    zMax: number,
    zMin: number,
    sw: number,
    sh: number,
    pad: number,
    idealX: number,
    idealY: number,
    tileHalfW: number,
    tileHalfH: number,
  ): boolean {
    if (this.nTiles === 0 || this.ax1 < this.ax0 || u0 <= 0) return false;
    const r = this.rects;
    for (let z = zMax; z >= zMin - 1e-9; z -= Z_STEP) {
      const u = u0 / z;
      const bw = (this.ax1 - this.ax0) / u;
      const bh = (this.ay1 - this.ay0) / u;
      const hw = tileHalfW * z * TILE_INSET;
      const hh = tileHalfH * z * TILE_INSET;
      // The box's left edge may run from the screen's left pad to where its right edge meets
      // the right pad (heads and corners may sit in the pad; tile centres may not).
      const xLo = pad - hw;
      const xHi = sw - pad + hw - bw;
      const yLo = pad - hh;
      const yHi = sh - pad + hh - bh;
      if (xHi < xLo || yHi < yLo) continue;
      const nx = this.candidates(this.cx, xLo, xHi, idealX - bw / 2, bw, 0, r);
      const ny = this.candidates(this.cy, yLo, yHi, idealY - bh / 2, bh, 1, r);
      // Nearest to the ideal place first.
      let n = 0;
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < ny; j++) {
          const dx = this.cx[i]! + bw / 2 - idealX;
          const dy = this.cy[j]! + bh / 2 - idealY;
          this.order[n] = i * 1024 + j;
          this.score[n] = dx * dx + dy * dy;
          n++;
        }
      }
      // Selection by repeated minimum: n is small and most solves stop at the first pick.
      for (let k = 0; k < n; k++) {
        let m = k;
        for (let q = k + 1; q < n; q++) if (this.score[q]! < this.score[m]!) m = q;
        if (m !== k) {
          const s = this.score[k]!;
          this.score[k] = this.score[m]!;
          this.score[m] = s;
          const o = this.order[k]!;
          this.order[k] = this.order[m]!;
          this.order[m] = o;
        }
        const i = (this.order[k]! / 1024) | 0;
        const j = this.order[k]! - i * 1024;
        const bx = this.cx[i]!;
        const by = this.cy[j]!;
        if (this.fits(bx, by, u, sw, sh, pad, hw, hh)) {
          // Centre in the room the HUD leaves: x, then y, then x again (the y move may
          // open or close room across).
          let cx = this.slide(bx, by, 0, u, sw, sh, pad, hw, hh);
          const cy = this.slide(cx, by, 1, u, sw, sh, pad, hw, hh);
          cx = this.slide(cx, cy, 0, u, sw, sh, pad, hw, hh);
          this.z = z;
          this.left = this.ax0 - cx * u;
          this.top = this.ay1 + cy * u;
          return true;
        }
      }
    }
    return false;
  }

  /**
   * The middle of the run of placements along one axis (0 x, 1 y) that fit, through the
   * fitting (bx, by): slide each way in `SLIDE` px steps while it still fits. Returns that axis's
   * new coordinate (the old one when the middle is within `SLIDE_MIN`).
   */
  private slide(
    bx: number,
    by: number,
    axis: number,
    u: number,
    sw: number,
    sh: number,
    pad: number,
    hw: number,
    hh: number,
  ): number {
    const at = axis === 0 ? bx : by;
    const limit = axis === 0 ? sw : sh;
    let lo = at;
    let hi = at;
    for (let d = SLIDE; d <= limit; d += SLIDE) {
      const v = at - d;
      if (
        !(axis === 0
          ? this.fits(v, by, u, sw, sh, pad, hw, hh)
          : this.fits(bx, v, u, sw, sh, pad, hw, hh))
      )
        break;
      lo = v;
    }
    for (let d = SLIDE; d <= limit; d += SLIDE) {
      const v = at + d;
      if (
        !(axis === 0
          ? this.fits(v, by, u, sw, sh, pad, hw, hh)
          : this.fits(bx, v, u, sw, sh, pad, hw, hh))
      )
        break;
      hi = v;
    }
    const mid = (lo + hi) / 2;
    return Math.abs(mid - at) < SLIDE_MIN ? at : mid;
  }

  /**
   * Placements of the box's near edge along one axis (0 x, 1 y) in [lo, hi]: the ideal, the
   * two extremes, evenly spread samples, and flush against each HUD rect's sides.
   */
  private candidates(
    out: Float64Array,
    lo: number,
    hi: number,
    ideal: number,
    size: number,
    axis: number,
    r: Float64Array,
  ): number {
    let n = 0;
    const add = (v: number): void => {
      if (v < lo - 1e-6 || v > hi + 1e-6 || n >= out.length) return;
      out[n++] = Math.max(lo, Math.min(hi, v));
    };
    add(Math.max(lo, Math.min(hi, ideal)));
    add(lo);
    add(hi);
    for (let i = 1; i < SAMPLES - 1; i++) add(lo + ((hi - lo) * i) / (SAMPLES - 1));
    for (let i = 0; i < this.nRects; i++) {
      const o = i * 4 + axis;
      add(r[o + 2]! + 1);
      add(r[o]! - size - 1);
    }
    return n;
  }
}
