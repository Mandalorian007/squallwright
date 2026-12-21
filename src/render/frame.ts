/**
 * Where the board sits among the HUD (board5 log). Pure geometry: no DOM, no engine.
 *
 * The board is a diamond, so its bounding box has four empty corners. The HUD lives in those
 * corners, and the camera fits the board's real outline against the HUD's blocks instead of
 * fitting a box into the rectangle the HUD leaves.
 *
 * The outline that must stay clear is the land's diamond, the bodies of units standing on its
 * edge tiles (with their health plates) and a sliver of the island's side under the near edge:
 * a convex nine-sided shape. `fitFrame` finds the largest such shape that lies inside the screen
 * and touches no HUD block, and returns its bounding box. `BoardCamera.fit` given that box as
 * its free rect lands on the same scale, pitch and place.
 *
 * It runs only when the layout changes, never per frame.
 */

/**
 * Headroom over a tile's centre (world units): the tallest wright (1.75) and her health plate.
 * Taller than a hill (1.05) on the same tile.
 */
export const HEAD = 2.05;
/** How much of the island's side shows under the land's near edge (world units). */
export const SKIRT = 0.3;
/** Half the width of a unit's body, in view units, kept clear beside an edge tile. */
const BODY = 0.35;
export const PITCH = (30 * Math.PI) / 180;
export const PITCH_MAX = (45 * Math.PI) / 180;
/** Clear CSS px between the outline and the screen's sides, and its top and bottom. */
export const EDGE_X = 6;
export const EDGE_Y = 4;

export interface FrameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Frame {
  /** The outline's bounding box grown by the edge margins: hand it to `BoardCamera.fit`. */
  rect: FrameRect;
  /** Camera pitch, radians. */
  pitch: number;
  /** CSS px per view unit: a tile's top is `Math.SQRT2 * scale` px across. */
  scale: number;
}

const N = 9;
/** The outline at scale 1 around the land's centre (x right, y down), and placed on screen. */
const unit = new Float64Array(N * 2);
const pts = new Float64Array(N * 2);

/**
 * Build the unit outline of a `w`×`h` board seen at `pitch`, with `skirtH` world units of the
 * island's side under the land's near edge.
 */
function outline(w: number, h: number, pitch: number, skirtH = SKIRT): void {
  const s = Math.sin(pitch);
  const c = Math.cos(pitch);
  const a = (w + h) / (2 * Math.SQRT2);
  const b = a * s;
  const half = Math.SQRT2 / 2;
  // Tile centres sit half a tile in from the land's corners; a unit there rises HEAD.
  const head = HEAD * c;
  const top = -(b - half * s) - head;
  const side = a - half + BODY;
  const skirt = skirtH * c;
  let i = 0;
  const put = (x: number, y: number): void => {
    unit[i++] = x;
    unit[i++] = y;
  };
  put(-BODY, top);
  put(BODY, top);
  put(side, -head);
  put(a, 0);
  put(a, skirt);
  put(0, b + skirt);
  put(-a, skirt);
  put(-a, 0);
  put(-side, -head);
}

/** True when the placed outline `pts` and the rect (x0..x1, y0..y1) do not overlap. */
function apart(cx: number, cy: number, x0: number, y0: number, x1: number, y1: number): boolean {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < N; i++) {
    const x = pts[i * 2] as number;
    const y = pts[i * 2 + 1] as number;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (maxX <= x0 || minX >= x1 || maxY <= y0 || minY >= y1) return true;
  // An edge of the outline with the whole rect on its outer side separates them.
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const px = pts[i * 2] as number;
    const py = pts[i * 2 + 1] as number;
    let nx = (pts[j * 2 + 1] as number) - py;
    let ny = px - (pts[j * 2] as number);
    // Point the normal away from the land's centre, which is inside the outline.
    if (nx * (cx - px) + ny * (cy - py) > 0) {
      nx = -nx;
      ny = -ny;
    }
    const d0 = nx * (x0 - px) + ny * (y0 - py);
    const d1 = nx * (x1 - px) + ny * (y0 - py);
    const d2 = nx * (x0 - px) + ny * (y1 - py);
    const d3 = nx * (x1 - px) + ny * (y1 - py);
    if (d0 >= 0 && d1 >= 0 && d2 >= 0 && d3 >= 0) return true;
  }
  return false;
}

function fits(
  k: number,
  cx: number,
  cy: number,
  bounds: FrameRect,
  keep: readonly FrameRect[],
  gap: number,
): boolean {
  for (let i = 0; i < N * 2; i += 2) {
    const x = cx + (unit[i] as number) * k;
    const y = cy + (unit[i + 1] as number) * k;
    if (
      x < bounds.x + EDGE_X ||
      x > bounds.x + bounds.width - EDGE_X ||
      y < bounds.y + EDGE_Y ||
      y > bounds.y + bounds.height - EDGE_Y
    ) {
      return false;
    }
    pts[i] = x;
    pts[i + 1] = y;
  }
  for (const r of keep) {
    if (r.width <= 0 || r.height <= 0) continue;
    if (!apart(cx, cy, r.x - gap, r.y - gap, r.x + r.width + gap, r.y + r.height + gap)) {
      return false;
    }
  }
  return true;
}

/** Best placement found by `largest`. */
const best = { k: 0, cx: 0, cy: 0 };

/** The largest scale at the current unit outline, over a grid of centres. */
function largest(bounds: FrameRect, keep: readonly FrameRect[], gap: number): void {
  best.k = 0;
  best.cx = bounds.x + bounds.width / 2;
  best.cy = bounds.y + bounds.height / 2;
  const mid = bounds.x + bounds.width / 2;
  const reach = Math.min(72, bounds.width / 6);
  const kMax = Math.max(bounds.width, bounds.height);
  // Centres nearest the middle first, so a tie keeps the board centred.
  for (let dx = 0; dx <= reach; dx += 3) {
    for (let sx = dx === 0 ? 1 : -1; sx <= 1; sx += 2) {
      const cx = mid + sx * dx;
      for (let cy = bounds.y; cy <= bounds.y + bounds.height; cy += 2) {
        // Shrinking a convex shape about a point inside it keeps it inside, so a centre that
        // cannot hold a little more than the best so far cannot beat it.
        const floor = best.k > 0 ? best.k * 1.002 : 1;
        if (!fits(floor, cx, cy, bounds, keep, gap)) continue;
        let lo = floor;
        let hi = kMax;
        for (let n = 0; n < 16; n++) {
          const m = (lo + hi) / 2;
          if (fits(m, cx, cy, bounds, keep, gap)) lo = m;
          else hi = m;
        }
        best.k = lo;
        best.cx = cx;
        best.cy = cy;
      }
    }
  }
}

/**
 * The largest board outline inside `bounds` that keeps `gap` px clear of every rect in `keep`
 * (all in the same CSS px space). Pitch is 30° unless raising it costs no width: then the tiles
 * grow taller, up to 45°. `skirt`: world units of the island's side kept on screen under the
 * land's near edge (frame8: phone landscape shows the whole cliff, so the island never runs off
 * the screen's bottom).
 */
export function fitFrame(
  bounds: FrameRect,
  keep: readonly FrameRect[],
  w: number,
  h: number,
  gap = 4,
  skirt = SKIRT,
): Frame {
  outline(w, h, PITCH, skirt);
  largest(bounds, keep, gap);
  let pitch = PITCH;
  let k = best.k;
  let cx = best.cx;
  let cy = best.cy;
  if (k > 0) {
    const want = k * 0.995;
    let lo = PITCH;
    let hi = PITCH_MAX;
    for (let n = 0; n < 7; n++) {
      const mid = n === 0 ? PITCH_MAX : (lo + hi) / 2;
      outline(w, h, mid, skirt);
      largest(bounds, keep, gap);
      if (best.k >= want) {
        lo = mid;
        pitch = mid;
        k = best.k;
        cx = best.cx;
        cy = best.cy;
        if (n === 0) break;
      } else hi = mid;
    }
  }
  outline(w, h, pitch, skirt);
  const a = (w + h) / (2 * Math.SQRT2);
  const top = unit[1] as number;
  const bottom = unit[11] as number;
  return {
    pitch,
    scale: k,
    rect: {
      x: cx - a * k - EDGE_X,
      y: cy + top * k - EDGE_Y,
      width: 2 * a * k + 2 * EDGE_X,
      height: (bottom - top) * k + 2 * EDGE_Y,
    },
  };
}
