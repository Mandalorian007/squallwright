/**
 * Board space. Rules coordinates are (x = column, y = row); the world is y-up with the board on
 * the XZ plane, centred on the origin: world x = x - W/2 + 0.5, world z = y - H/2 + 0.5. The
 * camera sits off the +x +z corner, so tile (0,0) is drawn at the top of the screen.
 *
 * Heights (world units, one tile = 1): land tops at LAND_Y, water lower, the sea lower still.
 * Chasms are holes down to the sea.
 */
import type { TileKind } from '../rules/types';

export const LAND_Y = 0;
export const WATER_Y = -0.3;
export const SEA_Y = -1.6;
/** Ice sits a hair over land, a crisp pale slab. */
export const ICE_Y = 0.04;
export const ROCK_H = 0.55;
export const MOUNTAIN_H = 1.05;
export const HOUSE_H = 0.5;
export const ROOF_H = 0.34;
/** The thin moss slab on a land top (the rest of the column is slate sides). */
export const TOP_SLAB = 0.1;
/** Gap between neighbouring columns, so each block reads as a block. */
export const GAP = 0.035;

/** The top surface height of a tile kind: where a unit stands, where marks are drawn. */
export function topOf(kind: TileKind): number {
  switch (kind) {
    case 'water':
      return WATER_Y;
    case 'chasm':
      return LAND_Y;
    case 'ice':
      return ICE_Y;
    case 'rock':
      return LAND_Y + ROCK_H;
    case 'mountain':
      return LAND_Y + MOUNTAIN_H;
    default:
      return LAND_Y;
  }
}

/** Where a unit standing on this kind has its feet (on chasm: a flier's hover height). */
export function standOf(kind: TileKind): number {
  if (kind === 'chasm') return LAND_Y;
  if (kind === 'house') return LAND_Y + HOUSE_H;
  return topOf(kind);
}

/** The top of the solid column a pick ray can hit (house: with its roof). */
export function solidTop(kind: TileKind, seeThrough: boolean): number {
  if (kind === 'house') return seeThrough ? LAND_Y : LAND_Y + HOUSE_H + ROOF_H;
  if (kind === 'mountain' || kind === 'rock') return seeThrough ? LAND_Y : topOf(kind);
  return topOf(kind);
}

/** Board-to-world mapping for a W×H board. Mutable so a new battle can resize it in place. */
export class BoardSpace {
  w = 8;
  h = 8;
  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
  }
  wx(x: number): number {
    return x - this.w / 2 + 0.5;
  }
  wz(y: number): number {
    return y - this.h / 2 + 0.5;
  }
  /** World x/z back to the nearest column/row (may be off the board). */
  tx(worldX: number): number {
    return Math.round(worldX + this.w / 2 - 0.5);
  }
  ty(worldZ: number): number {
    return Math.round(worldZ + this.h / 2 - 0.5);
  }
  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
}
