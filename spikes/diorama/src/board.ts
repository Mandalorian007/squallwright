/**
 * The spike's one board: an 8×8 Reedwater island, shared by the 3D diorama and the 2D painter so
 * the two are compared on the same content. Throwaway data, not the rules' map format.
 *
 * Tile (x, z): x runs to the right-down on screen, z to the left-down (the camera looks from the
 * +x +z corner), so "behind" a tile means smaller x and z.
 */

export type TileKind = 'land' | 'wet' | 'water' | 'chasm' | 'rock' | 'house';

export const SIZE = 8;

/** Rows are z = 0..7, columns x = 0..7. */
const MAP = [
  'LLLLWLLR',
  'LHLLWLLL',
  'LLLWWLLL',
  'LLWWwLCL',
  'LLWwLHCL',
  'RLWLLLLL',
  'LLWLHLLL',
  'LLWLLLLR',
];

/** Raised land: steps of `STEP` world units above the land top (the back corner is a low hill). */
const RAISE = [
  '22110000',
  '21100000',
  '11000000',
  '10000000',
  '00000000',
  '00000000',
  '00000000',
  '00000000',
];

const KIND: Record<string, TileKind> = {
  L: 'land',
  w: 'wet',
  W: 'water',
  C: 'chasm',
  R: 'rock',
  H: 'house',
};

/** World height of one elevation step. */
export const STEP = 0.3;
/** Top of plain land, of water (lower than land), and the sea the island sits on. */
export const LAND_Y = 0;
export const WATER_Y = -0.32;
export const SEA_Y = -1.6;
/** How far a rock stands over the land around it. */
export const ROCK_H = 0.55;

export interface Tile {
  x: number;
  z: number;
  kind: TileKind;
  /** Elevation steps (land only). */
  elev: number;
  /** World y of the walkable top (sea level for a chasm). */
  top: number;
}

export const tiles: Tile[] = [];
for (let z = 0; z < SIZE; z++) {
  for (let x = 0; x < SIZE; x++) {
    const kind = KIND[MAP[z]![x]!]!;
    const elev = kind === 'water' || kind === 'chasm' ? 0 : Number(RAISE[z]![x]!);
    let top = LAND_Y + elev * STEP;
    if (kind === 'water') top = WATER_Y;
    if (kind === 'chasm') top = SEA_Y;
    if (kind === 'rock') top += ROCK_H;
    tiles.push({ x, z, kind, elev, top });
  }
}

export const tileAt = (x: number, z: number): Tile | undefined =>
  x < 0 || z < 0 || x >= SIZE || z >= SIZE ? undefined : tiles[z * SIZE + x];

/** World centre of a tile (the board is centred on the origin, one unit per tile). */
export const wx = (x: number) => x - SIZE / 2 + 0.5;
export const wz = (z: number) => z - SIZE / 2 + 0.5;

export type UnitKind = 'wren' | 'hesper' | 'beetle' | 'shellback';
export interface Unit {
  kind: UnitKind;
  x: number;
  z: number;
}

/** The beetle at (4, 3) stands right behind the house at (5, 4): the occlusion test case. */
export const units: Unit[] = [
  { kind: 'wren', x: 3, z: 5 },
  { kind: 'hesper', x: 5, z: 1 },
  { kind: 'beetle', x: 4, z: 3 },
  { kind: 'shellback', x: 6, z: 6 },
];

/** Enemy intent (signal orange) tiles: the beetle's hit and the shellback's. */
export const intents: [number, number][] = [
  [4, 4],
  [6, 5],
];

/** The chain path Wren's bolt arcs along: tile to tile through the river. */
export const arcPath: [number, number][] = [
  [3, 5],
  [2, 5],
  [2, 4],
  [3, 3],
  [4, 3],
];

/** Tiles the squall's sky bolts strike, in turn. */
export const squallTiles: [number, number][] = [
  [1, 6],
  [6, 2],
  [3, 1],
];
