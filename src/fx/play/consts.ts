/**
 * Shared constants of the fx parts: direction steps and effect lifetimes.
 */
import type { Dir } from '../../rules/types';

export const DX: Record<Dir, number> = { N: 0, E: 1, S: 0, W: -1 };
export const DY: Record<Dir, number> = { N: -1, E: 0, S: 1, W: 0 };

/** fx8: how long the Gust's wedge of wind stays on the board, seconds (full for ~60% of it). */
export const GUST_LANE_LIFE = 0.6;
/** sync10: the Bolt's line from Wren's staff to its target stays hot this long, s. */
export const BOLT_STAFF_LIFE = 0.12;

/** Frames the layer draws its warm-up instances for after it is made or `warm()` is called. */
export const WARM_FRAMES = 3;
