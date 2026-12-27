/**
 * What each Drowned intent kind hits and how it points there, as data. The overlays draw every
 * intent from this table (signal tiles plus an arrow or a lob arc), and the occlusion pass reads
 * the same tiles to keep threatened tiles in view. Nothing here draws or allocates.
 *
 * A new intent kind (a boss's channel, drag or chorus) is one entry in `INTENTS`: the mapped
 * type makes the build fail until it has one. `tiles` names every tile it will hit, with
 * `DIG` on a tile it turns to water, `FROST` on one it sings cold, `CATCH` where a chain stops;
 * `pointer` (optional) says where the arrow or arc runs, `drag` (optional) where what it catches
 * is dragged. `BoardQuery` is what an intent may ask of the board (a chain stops on what it
 * meets, so its tiles depend on the board as it stands). A
 * kind the table doesn't know at run time (rules ahead of render) still shows its tiles if it
 * carries `x, y` or `tiles`, so the board never hides a threat outright.
 */
import type { Coord, Dir, Intent, TileKind } from '../rules/types';
import type { UnitView } from './model';

/** The attacker as the table sees it: its footprint's top-left tile, size, and drawn position. */
export interface Attacker {
  /** Footprint top-left, whole tiles. */
  x: number;
  y: number;
  size: number;
  /** Where it is drawn now (floats while it moves): the arc starts here. */
  fx: number;
  fy: number;
}

/** Tile flags. DIG: the intent turns this tile to water (the Dredger). */
export const DIG = 1;
/** FROST: the tile is sung cold, not hit (the Choir): water to ice, units on water freeze. */
export const FROST = 2;
/** CATCH: the chain stops here on the unit or house it catches (the Anchor). */
export const CATCH = 4;
/** CHAIN: a tile the Anchor's chain runs over (it hits only what it catches). */
export const CHAIN = 8;
/**
 * SOAK: the tile is flooded, not struck (a flood): ground turns to water, a house on it is hit,
 * a unit on it takes nothing. Comes with `DIG`.
 */
export const SOAK = 16;

/** What an intent needs to know about the board (the Anchor's chain stops on what it meets). */
export interface BoardQuery {
  /** The tile's kind; null off the board. */
  kind(x: number, y: number): TileKind | null;
  /** The live unit whose footprint covers (x, y). */
  unitAt(x: number, y: number): UnitView | null;
  /** Won't be moved: frozen, braced or a boss (R-6 step 1). */
  resists(u: UnitView): boolean;
  flier(u: UnitView): boolean;
  /** Eats what is moved into it (the Maelstrom's eye, R-6 step 2.2). */
  eater(u: UnitView): boolean;
}

/**
 * Where a chain drags what it catches (R-6 forced movement, simulated on the view): from (x, y)
 * `steps` tiles along (dx, dy), out of `want`. `bump` 1 when it stops on a blocker at (bx, by),
 * `fall` 1 when it is lost (a chasm at (x, y) + steps, or an eater at (bx, by)). `steps` 0 and `resisted` 1 when the unit won't move.
 */
export interface DragMark {
  x: number;
  y: number;
  dx: number;
  dy: number;
  want: number;
  steps: number;
  resisted: number;
  bump: number;
  bx: number;
  by: number;
  fall: number;
}

/** Receives each tile an intent hits, with flags (`DIG`). */
export type HitSink = (x: number, y: number, flags: number) => void;

/** How the attacker points at its tiles: an arrow from tile a toward b, or a lob arc. */
export interface Pointer {
  kind: 'arrow' | 'arc';
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export interface IntentSpec<I extends Intent = Intent> {
  tiles(u: Attacker, it: I, hit: HitSink, board: BoardQuery): void;
  /**
   * Fill `out` and return true to draw a pointer. `lane` counts from 0: a two-way line has a
   * pointer per lane, every other kind only lane 0.
   */
  pointer?(u: Attacker, it: I, out: Pointer, lane: number): boolean;
  /** Fill `out` and return true when the lane's catch is dragged (the Anchor). */
  drag?(u: Attacker, it: I, board: BoardQuery, out: DragMark, lane: number): boolean;
}

export const DIR_X: Record<Dir, number> = { N: 0, E: 1, S: 0, W: -1 };
export const DIR_Y: Record<Dir, number> = { N: -1, E: 0, S: 1, W: 0 };

/** The tile on the footprint's edge facing `dir` (where a line starts). */
const lineStart = (u: Attacker, dir: Dir): { sx: number; sy: number } => {
  const dx = DIR_X[dir];
  const dy = DIR_Y[dir];
  START.sx = dx > 0 ? u.x + u.size - 1 : u.x;
  START.sy = dy > 0 ? u.y + u.size - 1 : u.y;
  return START;
};
const START = { sx: 0, sy: 0 };
const OPPOSITE: Record<Dir, Dir> = { N: 'S', S: 'N', E: 'W', W: 'E' };

/**
 * A line's lanes: lane 0 runs from the footprint's `dir` edge; a two-way chain (`both`, the
 * Anchor, R-12.20) adds lane 1 from the opposite edge along the same row or column. Null for a
 * lane the line doesn't have.
 */
function laneDir(it: Extract<Intent, { kind: 'line' }>, lane: number): Dir | null {
  if (lane === 0) return it.dir;
  if (lane === 1 && it.both) return OPPOSITE[it.dir];
  return null;
}

/** Hit one lane's tiles, stopping on the catch when the line is a chain. */
function laneTiles(
  u: Attacker,
  it: Extract<Intent, { kind: 'line' }>,
  dir: Dir,
  hit: HitSink,
  board: BoardQuery,
): void {
  const { sx, sy } = lineStart(u, dir);
  const dx = DIR_X[dir];
  const dy = DIR_Y[dir];
  const flags = (it.dig ? DIG : 0) | (it.drag ? CHAIN : 0);
  for (let k = 1; k <= it.length; k++) {
    const x = sx + dx * k;
    const y = sy + dy * k;
    // A chain (drag) stops on the first unit or house it meets (bosses.ts chainCatch).
    if (it.drag && catches(u, x, y, board)) {
      hit(x, y, flags | CATCH);
      return;
    }
    hit(x, y, flags);
  }
}

type Table = { [K in Intent['kind']]: IntentSpec<Extract<Intent, { kind: K }>> };

export const INTENTS: Table = {
  melee: {
    tiles: (u, it, hit) => hit(u.x + it.dx, u.y + it.dy, 0),
    pointer(u, it, out) {
      const tx = u.x + it.dx;
      const ty = u.y + it.dy;
      out.kind = 'arrow';
      out.ax = Math.max(u.x, Math.min(u.x + u.size - 1, tx));
      out.ay = Math.max(u.y, Math.min(u.y + u.size - 1, ty));
      out.bx = tx;
      out.by = ty;
      return true;
    },
  },
  sweep: {
    // The Raker: the front tile and its two neighbours across the swing (on the board only).
    tiles(u, it, hit, board) {
      for (const k of [0, -1, 1]) {
        const x = u.x + it.dx + k * Math.abs(it.dy);
        const y = u.y + it.dy + k * Math.abs(it.dx);
        if (board.kind(x, y) !== null) hit(x, y, 0);
      }
    },
    pointer(u, it, out) {
      out.kind = 'arrow';
      out.ax = u.x;
      out.ay = u.y;
      out.bx = u.x + it.dx;
      out.by = u.y + it.dy;
      return true;
    },
  },
  lob: {
    tiles: (_u, it, hit) => hit(it.x, it.y, 0),
    pointer(u, it, out) {
      out.kind = 'arc';
      out.ax = u.fx;
      out.ay = u.fy;
      out.bx = it.x;
      out.by = it.y;
      return true;
    },
  },
  flood: {
    tiles(_u, it, hit) {
      const flags = it.frost ? FROST : DIG | SOAK;
      for (let j = 0; j < 4; j++) hit(it.x + (j & 1), it.y + (j >> 1), flags);
    },
  },
  pull: {
    tiles(u, _it, hit) {
      for (let yy = u.y - 1; yy <= u.y + u.size; yy++) {
        for (let xx = u.x - 1; xx <= u.x + u.size; xx++) {
          const inside = xx >= u.x && yy >= u.y && xx < u.x + u.size && yy < u.y + u.size;
          if (!inside) hit(xx, yy, 0);
        }
      }
    },
  },
  line: {
    tiles(u, it, hit, board) {
      for (let lane = 0; lane < 2; lane++) {
        const dir = laneDir(it, lane);
        if (dir) laneTiles(u, it, dir, hit, board);
      }
    },
    drag(u, it, board, out, lane) {
      const dir = laneDir(it, lane);
      if (!it.drag || !dir) return false;
      const { sx, sy } = lineStart(u, dir);
      const dx = DIR_X[dir];
      const dy = DIR_Y[dir];
      for (let k = 1; k <= it.length; k++) {
        const x = sx + dx * k;
        const y = sy + dy * k;
        if (!catches(u, x, y, board)) continue;
        const v = board.unitAt(x, y);
        if (!v) return false; // A house: hit, not dragged.
        simulateDrag(v, 0 - dx, 0 - dy, it.drag, board, out);
        return true;
      }
      return false;
    },
    pointer(u, it, out, lane) {
      const dir = laneDir(it, lane);
      if (!dir) return false;
      const { sx, sy } = lineStart(u, dir);
      out.kind = 'arrow';
      out.ax = sx;
      out.ay = sy;
      out.bx = sx + DIR_X[dir];
      out.by = sy + DIR_Y[dir];
      return true;
    },
  },
  strikes: {
    tiles(_u, it, hit) {
      for (let k = 0; k < it.tiles.length; k++) hit(it.tiles[k]!.x, it.tiles[k]!.y, 0);
    },
  },
};

/** Does the Anchor's chain catch something at (x, y)? Its own footprint never counts. */
function catches(u: Attacker, x: number, y: number, board: BoardQuery): boolean {
  if (x >= u.x && y >= u.y && x < u.x + u.size && y < u.y + u.size) return false;
  return board.unitAt(x, y) !== null || board.kind(x, y) === 'house';
}

/** R-6 on the view: where a dragged unit ends (edge, bump, chasm fall, ice slide). */
function simulateDrag(
  v: UnitView,
  dx: number,
  dy: number,
  want: number,
  board: BoardQuery,
  out: DragMark,
): void {
  let x = Math.round(v.x);
  let y = Math.round(v.y);
  out.x = x;
  out.y = y;
  out.dx = dx;
  out.dy = dy;
  out.want = want;
  out.steps = 0;
  out.resisted = 0;
  out.bump = 0;
  out.fall = 0;
  out.bx = x;
  out.by = y;
  if (board.resists(v)) {
    out.resisted = 1;
    return;
  }
  const flier = board.flier(v);
  let left = want;
  // A slide on ice spends no step; cap the walk at the board's size for safety.
  for (let guard = 0; left > 0 && guard < 64; guard++) {
    const tx = x + dx;
    const ty = y + dy;
    const k = board.kind(tx, ty);
    if (k === null) return; // The edge: stops, no damage.
    const w = board.unitAt(tx, ty);
    if (w && w !== v && board.eater(w)) {
      out.fall = 1;
      out.bx = tx;
      out.by = ty;
      return;
    }
    if ((w && w !== v) || k === 'rock' || k === 'mountain' || k === 'house') {
      out.bump = 1;
      out.bx = tx;
      out.by = ty;
      return;
    }
    x = tx;
    y = ty;
    out.steps++;
    if (k === 'chasm' && !flier) {
      out.fall = 1;
      return;
    }
    if (k === 'ice' && !flier) continue;
    left--;
  }
}

const warned = new Set<string>();

/**
 * Every tile `it` hits, into `hit`. A kind missing from the table falls back to its `x, y` or
 * `tiles` fields (and warns once in dev).
 */
export function intentTiles(u: Attacker, it: Intent, hit: HitSink, board: BoardQuery): void {
  const spec = (INTENTS as Record<string, IntentSpec | undefined>)[it.kind];
  if (spec) {
    spec.tiles(u, it, hit, board);
    return;
  }
  const loose = it as unknown as { kind: string; x?: unknown; y?: unknown; tiles?: unknown };
  if (import.meta.env?.DEV && !warned.has(loose.kind)) {
    warned.add(loose.kind);
    console.warn(`render: no telegraph for intent kind '${loose.kind}' (src/render/intents.ts)`);
  }
  if (typeof loose.x === 'number' && typeof loose.y === 'number') hit(loose.x, loose.y, 0);
  if (Array.isArray(loose.tiles)) {
    for (const t of loose.tiles as Coord[]) hit(t.x, t.y, 0);
  }
}

/** Fill `out` with the intent's pointer; false when it has none. */
/** The most lanes (pointers, drags) any intent has: loop `lane` below this. */
export const MAX_LANES = 2;

export function intentPointer(u: Attacker, it: Intent, out: Pointer, lane = 0): boolean {
  const spec = (INTENTS as Record<string, IntentSpec | undefined>)[it.kind];
  if (!spec?.pointer) return false;
  // Kinds with one pointer ignore `lane`: only lane 0 draws.
  if (lane > 0 && it.kind !== 'line') return false;
  return spec.pointer(u, it, out, lane);
}

/** Fill `out` with where the intent drags what it catches; false when it drags nothing. */
export function intentDrag(
  u: Attacker,
  it: Intent,
  board: BoardQuery,
  out: DragMark,
  lane = 0,
): boolean {
  const spec = (INTENTS as Record<string, IntentSpec | undefined>)[it.kind];
  return spec?.drag ? spec.drag(u, it, board, out, lane) : false;
}
