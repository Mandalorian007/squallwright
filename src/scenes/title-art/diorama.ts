/**
 * The title's diorama as data: a strip of drowned coast laid along the screen's horizontal (the
 * iso view's x - y diagonal), so one island reads left to right on a phone in landscape.
 *
 *   left    the village: four whitewashed houses, lamps lit;
 *   middle  a river running down to the sea through wet ground;
 *   right   a raised rise where the three wrights stand, with rocks and a hill behind them.
 *
 * Out at sea, back and to the left (world -x), the storm.
 *
 * Plain data and a little arithmetic: no engine import, so it is unit tested in Node.
 */
import type { Tile, TileKind } from '../../rules/types';

// '.' sea, G ground, g wet ground, W water, H house, R rock, M mountain, U the rise (ground,
// lifted). Rules (x = column, y = row); screen right is +x -y, screen down is +x +y.
export const MAP = [
  '............',
  '......GUUR..',
  '.....GUUUGM.',
  '....GgUUGGR.',
  '....gWgGGG..',
  '...GWWgGG...',
  '..GgWgGG....',
  '.GHGWGG.....',
  '.HGGWHG.....',
  'GGHGG.......',
  '.GGR........',
  '............',
] as const;

export const SIZE = MAP.length;

const KIND: Record<string, TileKind> = {
  '.': 'chasm',
  G: 'ground',
  g: 'ground',
  U: 'ground',
  W: 'water',
  H: 'house',
  R: 'rock',
  M: 'mountain',
};

/** How far the rise stands over the land (world units, one tile = 1). */
export const RISE_H = 0.42;

/** The three wrights on the rise, left to right on screen; `turn` from facing the storm (rad). */
export const WRIGHTS = [
  { id: 'osric', x: 6, y: 3, turn: 0.35 },
  { id: 'wren', x: 7, y: 2, turn: 0 },
  { id: 'hesper', x: 8, y: 1, turn: -0.3 },
] as const;

export type WrightId = (typeof WRIGHTS)[number]['id'];

export interface DioramaTiles {
  w: number;
  h: number;
  tiles: Tile[];
  /** True where the tile is part of the rise. */
  rise: boolean[];
}

/** The map as rules tiles (wet ground keeps 2 turns; nothing is hit). */
export function buildTiles(): DioramaTiles {
  const tiles: Tile[] = [];
  const rise: boolean[] = [];
  for (let y = 0; y < SIZE; y++) {
    const row = MAP[y]!;
    for (let x = 0; x < SIZE; x++) {
      const ch = row[x]!;
      const kind = KIND[ch];
      if (!kind) throw new Error(`title-art: unknown map glyph "${ch}" at ${x},${y}`);
      tiles.push({ kind, wet: ch === 'g' ? 2 : 0, hits: 0 });
      rise.push(ch === 'U');
    }
  }
  return { w: SIZE, h: SIZE, tiles, rise };
}

/** World x of a column (the board's mapping: centred on the origin). */
export const worldX = (x: number): number => x - SIZE / 2 + 0.5;
/** World z of a row. */
export const worldZ = (y: number): number => y - SIZE / 2 + 0.5;

/**
 * The storm's cell out at sea: up and to the left of the island on screen (world -x, a little
 * -z), so the wrights on the rise look out at it across the water. `base` is the cloud base's
 * height over the sea.
 */
export const STORM = { x: -11.5, z: -5, base: 3.2 } as const;

/**
 * Where the cell stands for the screen's shape: a tall portrait screen has sky above the title
 * to fill, so the cell comes round behind the island; a wide one keeps it off to the left.
 * `t` is camera.ts's aspect blend (0 portrait, 1 landscape).
 */
export const STORM_PORTRAIT = { x: -8.5, z: -7.5 } as const;
export const STORM_LANDSCAPE = { x: -13.6, z: -2.9 } as const;

export function stormAt(t: number, out: { x: number; z: number }): { x: number; z: number } {
  out.x = STORM_PORTRAIT.x + (STORM_LANDSCAPE.x - STORM_PORTRAIT.x) * t;
  out.z = STORM_PORTRAIT.z + (STORM_LANDSCAPE.z - STORM_PORTRAIT.z) * t;
  return out;
}

/** One cloud lump: offset (dx, dy over the sea, dz) round `STORM`, and radii (x, y, z). */
export type Lump = readonly [number, number, number, number, number, number];

/**
 * The cell as lumps, a cumulonimbus: a broad dark base, a tower narrowing upward, and an anvil
 * spread wide at the top. Built once.
 */
export const CLOUDS: readonly Lump[] = [
  // Base: wide, flat, darkest.
  [0, 3.4, 0, 2.6, 0.9, 2.4],
  [-2.3, 3.3, 1.2, 2.1, 0.8, 1.9],
  [2.2, 3.3, -1, 2.2, 0.8, 2],
  [1, 3.5, 2.1, 1.9, 0.8, 1.7],
  [-1.2, 3.5, -2.1, 2, 0.8, 1.8],
  [3.4, 3.1, 1.4, 1.6, 0.7, 1.4],
  // Tower.
  [0.2, 4.7, 0.1, 2.2, 1.3, 2],
  [-1, 5.7, 0.6, 1.8, 1.3, 1.7],
  [1.1, 5.9, -0.5, 1.7, 1.2, 1.6],
  [0.1, 7, 0.2, 1.7, 1.2, 1.6],
  [-0.6, 8, -0.3, 1.5, 1.1, 1.4],
  // Anvil: wide and thin at the top.
  [0, 9, 0, 3.4, 0.55, 3],
  [-2.8, 9.1, 1.6, 2.4, 0.45, 2],
  [2.6, 9.15, -1.8, 2.6, 0.45, 2.2],
  [-1.2, 9.35, -2.6, 2, 0.4, 1.8],
  [1.6, 9.3, 2.2, 1.9, 0.4, 1.7],
  // A low trailing cell to the right, so the sky is not one lump.
  [6.5, 2.8, -6.5, 1.9, 0.7, 1.7],
  [7.8, 3.0, -5.4, 1.5, 0.6, 1.4],
  [5.6, 3.25, -5.2, 1.4, 0.6, 1.3],
];

/** Rain curtains under the cell: (dx, dz, width, depth) round `STORM`, from the sea to the base. */
export const CURTAINS: readonly (readonly [number, number, number, number])[] = [
  [-0.8, 0.9, 1.6, 0.5],
  [1.4, -0.4, 1.2, 0.45],
  [-2.2, -0.6, 1, 0.4],
  [0.4, 2, 1.1, 0.4],
];

/** Where bolts may land: a disc on the sea under the cell (offset from its centre, radius). */
export const STRIKE_ZONE = { dx: 0.3, dz: 0.4, r: 2 } as const;
