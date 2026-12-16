/**
 * What each Drowned intent kind hits and how it points there, as data. The overlays draw every
 * intent from this table (signal tiles plus an arrow or a lob arc), and the occlusion pass reads
 * the same tiles to keep threatened tiles in view. Nothing here draws or allocates.
 *
 * A new intent kind (a boss's channel, drag or chorus) is one entry in `INTENTS`: the mapped
 * type makes the build fail until it has one. `tiles` names every tile it will hit, with
 * `DIG` on a tile it turns to water; `pointer` (optional) says where the arrow or arc runs. A
 * kind the table doesn't know at run time (rules ahead of render) still shows its tiles if it
 * carries `x, y` or `tiles`, so the board never hides a threat outright.
 */
import type { Coord, Dir, Intent } from '../rules/types';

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

/** A tile flag: the intent turns this tile to water (a dig). */
export const DIG = 1;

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
  tiles(u: Attacker, it: I, hit: HitSink): void;
  /** Fill `out` and return true to draw a pointer. */
  pointer?(u: Attacker, it: I, out: Pointer): boolean;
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
      for (let j = 0; j < 4; j++) hit(it.x + (j & 1), it.y + (j >> 1), 0);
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
    tiles(u, it, hit) {
      const { sx, sy } = lineStart(u, it.dir);
      const dx = DIR_X[it.dir];
      const dy = DIR_Y[it.dir];
      const flags = it.dig ? DIG : 0;
      for (let k = 1; k <= it.length; k++) hit(sx + dx * k, sy + dy * k, flags);
    },
    pointer(u, it, out) {
      const { sx, sy } = lineStart(u, it.dir);
      out.kind = 'arrow';
      out.ax = sx;
      out.ay = sy;
      out.bx = sx + DIR_X[it.dir];
      out.by = sy + DIR_Y[it.dir];
      return true;
    },
  },
  strikes: {
    tiles(_u, it, hit) {
      for (let k = 0; k < it.tiles.length; k++) hit(it.tiles[k]!.x, it.tiles[k]!.y, 0);
    },
  },
};

const warned = new Set<string>();

/**
 * Every tile `it` hits, into `hit`. A kind missing from the table falls back to its `x, y` or
 * `tiles` fields (and warns once in dev).
 */
export function intentTiles(u: Attacker, it: Intent, hit: HitSink): void {
  const spec = (INTENTS as Record<string, IntentSpec | undefined>)[it.kind];
  if (spec) {
    spec.tiles(u, it, hit);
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
export function intentPointer(u: Attacker, it: Intent, out: Pointer): boolean {
  const spec = (INTENTS as Record<string, IntentSpec | undefined>)[it.kind];
  return spec?.pointer ? spec.pointer(u, it, out) : false;
}
