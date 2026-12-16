/**
 * Where a preview glyph ("-N", the kill skull) may sit on screen (glyph9, critic8 P3): inside
 * the safe area and clear of the HUD's keepout rects, like the health plates. A glyph over a
 * unit near the top edge was cut off by the screen's edge.
 *
 * Pure and allocation-free: the caller projects the glyph's centre and size to CSS px, and this
 * returns the smallest screen shift (into `out`) that keeps the glyph's box in the area and out
 * of every keepout. The caller turns the shift back into world units.
 */

export interface GlyphRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Shift a glyph box centred at (cx, cy), half-size (hw, hh) in CSS px, into `area` and out of
 * every `keep` rect. Writes the shift into `out` (dx right, dy down). Tries the box where it is
 * (pulled into the area), then each way out of one rect, then of one rect and then another,
 * and keeps the shortest shift that is clear of every rect. When none is, it keeps the box in
 * the area only.
 */
export function fitGlyph(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  area: GlyphRect,
  keep: readonly GlyphRect[] | null,
  out: { dx: number; dy: number },
): void {
  const bx = inside(cx - hw, cx + hw, area.x, area.x + area.width);
  const by = inside(cy - hh, cy + hh, area.y, area.y + area.height);
  out.dx = bx;
  out.dy = by;
  if (!keep || keep.length === 0) return;
  const S = scratch;
  S.cx = cx;
  S.cy = cy;
  S.hw = hw;
  S.hh = hh;
  S.area = area;
  S.keep = keep;
  S.best = Number.POSITIVE_INFINITY;
  S.ox = bx;
  S.oy = by;
  if (clear(bx, by)) return;
  for (let i = 0; i < keep.length; i++) {
    for (let a = 0; a < 4; a++) {
      const x1 = exitX(keep[i]!, a, bx);
      const y1 = exitY(keep[i]!, a, by);
      consider(x1, y1);
      for (let j = 0; j < keep.length; j++) {
        if (j === i) continue;
        for (let b = 0; b < 4; b++) consider(exitX(keep[j]!, b, x1), exitY(keep[j]!, b, y1));
      }
    }
  }
  S.keep = null;
  if (S.best === Number.POSITIVE_INFINITY) return;
  out.dx = S.ox;
  out.dy = S.oy;
}

/** The search's state: one module scratch, so a fit allocates nothing. */
const scratch = {
  cx: 0,
  cy: 0,
  hw: 0,
  hh: 0,
  area: { x: 0, y: 0, width: 0, height: 0 } as GlyphRect,
  keep: null as readonly GlyphRect[] | null,
  best: 0,
  ox: 0,
  oy: 0,
};

/** The shift that takes the box (at shift dx) just past rect `k` on side `a` (0 left, 1 right). */
function exitX(k: GlyphRect, a: number, dx: number): number {
  const S = scratch;
  if (a === 0) return k.x - (S.cx + S.hw);
  if (a === 1) return k.x + k.width - (S.cx - S.hw);
  return dx;
}

/** As `exitX`, for y (2 above, 3 below). */
function exitY(k: GlyphRect, a: number, dy: number): number {
  const S = scratch;
  if (a === 2) return k.y - (S.cy + S.hh);
  if (a === 3) return k.y + k.height - (S.cy - S.hh);
  return dy;
}

/** Keep shift (dx, dy) if it is in the area, clear of every rect, and the shortest yet. */
function consider(dx: number, dy: number): void {
  const S = scratch;
  const d = Math.abs(dx) + Math.abs(dy);
  if (d >= S.best) return;
  const a = S.area;
  const e = 1e-6;
  if (S.cx + dx - S.hw < a.x - e || S.cx + dx + S.hw > a.x + a.width + e) return;
  if (S.cy + dy - S.hh < a.y - e || S.cy + dy + S.hh > a.y + a.height + e) return;
  if (!clear(dx, dy)) return;
  S.best = d;
  S.ox = dx;
  S.oy = dy;
}

/** Whether the box at shift (dx, dy) touches no keepout rect. */
function clear(dx: number, dy: number): boolean {
  const S = scratch;
  const keep = S.keep!;
  const l = S.cx + dx - S.hw;
  const r = S.cx + dx + S.hw;
  const t = S.cy + dy - S.hh;
  const b = S.cy + dy + S.hh;
  for (let i = 0; i < keep.length; i++) {
    const k = keep[i]!;
    if (!(r <= k.x || l >= k.x + k.width || b <= k.y || t >= k.y + k.height)) return false;
  }
  return true;
}

/** The shift that puts span [a, b] inside [lo, hi] (its start, if it is the wider). */
function inside(a: number, b: number, lo: number, hi: number): number {
  if (b - a >= hi - lo) return lo - a;
  if (a < lo) return lo - a;
  if (b > hi) return hi - b;
  return 0;
}
