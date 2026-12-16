// Geometry (R-1): directions, coordinates, reading order. Pure helpers, no state.

import type { Coord, Dir } from './types';

/** Direction order N, E, S, W (R-1.3, P-02). */
export const DIRS: readonly Dir[] = ['N', 'E', 'S', 'W'];

export const DX: Record<Dir, number> = { N: 0, E: 1, S: 0, W: -1 };
export const DY: Record<Dir, number> = { N: -1, E: 0, S: 1, W: 0 };

const LEFT: Record<Dir, Dir> = { N: 'W', E: 'N', S: 'E', W: 'S' };
const RIGHT: Record<Dir, Dir> = { N: 'E', E: 'S', S: 'W', W: 'N' };
const OPPOSITE: Record<Dir, Dir> = { N: 'S', E: 'W', S: 'N', W: 'E' };

/** Counter-clockwise neighbour of d (R-1.3). */
export const leftOf = (d: Dir): Dir => LEFT[d];
/** Clockwise neighbour of d (R-1.3). */
export const rightOf = (d: Dir): Dir => RIGHT[d];
export const opposite = (d: Dir): Dir => OPPOSITE[d];

export const at = (x: number, y: number): Coord => ({ x, y });

/** P + k·d. */
export const step = (p: Coord, d: Dir, k = 1): Coord => ({
  x: p.x + DX[d] * k,
  y: p.y + DY[d] * k,
});

export const sameCoord = (a: Coord, b: Coord): boolean => a.x === b.x && a.y === b.y;

export const manhattan = (a: Coord, b: Coord): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export const chebyshev = (a: Coord, b: Coord): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Reading order compare: row (y) ascending, then column (x) ascending (R-1). */
export const readingOrder = (a: Coord, b: Coord): number => a.y - b.y || a.x - b.x;

/**
 * The direction from `from` to `to` when they share a row or column (else null).
 * Used to name the aim of an ability.
 */
export function dirTo(from: Coord, to: Coord): Dir | null {
  if (from.x === to.x && to.y < from.y) return 'N';
  if (from.y === to.y && to.x > from.x) return 'E';
  if (from.x === to.x && to.y > from.y) return 'S';
  if (from.y === to.y && to.x < from.x) return 'W';
  return null;
}
