/**
 * Board space: rules tiles (x = column, y = row) to world points in the diorama.
 *
 * The C11 `RenderLayer` gives screen points only, so fx keeps the render spike's world layout
 * (docs/research/render-spike.md, D-010): one world unit per tile, the board centred on the
 * origin, rows running along +z, land tops at y = 0, water 0.32 lower, the sea at -1.6. If the
 * board's layer has a `tileTop(x, y)` (an optional extension, see `BoardHeights`), fx uses its
 * heights instead, so raised ground or a retuned water line still lines up.
 */
import type { BattleState, TileKind } from '../rules/types';

export const LAND_Y = 0;
export const WATER_Y = -0.32;
export const SEA_Y = -1.6;
export const ROCK_H = 0.55;
export const MOUNTAIN_H = 0.62;

/** An optional extension a RenderLayer may have: the world height of a tile's visible top. */
export interface BoardHeights {
  tileTop?(x: number, y: number): number;
}

export class BoardSpace {
  width = 8;
  height = 8;
  private kinds: TileKind[] = [];
  private wetTurns: number[] = [];
  private heights: BoardHeights | null;

  constructor(heights: BoardHeights | null = null) {
    this.heights = heights && typeof heights.tileTop === 'function' ? heights : null;
    this.kinds.length = 64;
    this.kinds.fill('ground');
    this.wetTurns.length = 64;
    this.wetTurns.fill(0);
  }

  /** Take the board's shape from a battle. Returns true when any tile kind changed. */
  sync(battle: BattleState): boolean {
    let changed = battle.width !== this.width || battle.height !== this.height;
    this.width = battle.width;
    this.height = battle.height;
    const n = battle.width * battle.height;
    if (this.kinds.length !== n) {
      this.kinds.length = n;
      this.wetTurns.length = n;
    }
    for (let i = 0; i < n; i++) {
      const t = battle.tiles[i];
      const k = t ? t.kind : 'ground';
      if (this.kinds[i] !== k) changed = true;
      this.kinds[i] = k;
      this.wetTurns[i] = t ? t.wet : 0;
    }
    return changed;
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  kind(x: number, y: number): TileKind {
    return this.inside(x, y) ? (this.kinds[y * this.width + x] ?? 'ground') : 'chasm';
  }

  /** Change one tile's kind (a `tile` event as it plays, before the next sync). */
  setKind(x: number, y: number, kind: TileKind): void {
    if (this.inside(x, y)) this.kinds[y * this.width + x] = kind;
  }

  wet(x: number, y: number): number {
    return this.inside(x, y) ? (this.wetTurns[y * this.width + x] ?? 0) : 0;
  }

  /** World x of a column's centre (fractional columns are fine). */
  wx(x: number): number {
    return x - this.width / 2 + 0.5;
  }

  /** World z of a row's centre. */
  wz(y: number): number {
    return y - this.height / 2 + 0.5;
  }

  /** Where a unit stands or a splash lands: the water line, a chasm's lid, else the land top. */
  floorY(x: number, y: number): number {
    const k = this.kind(x, y);
    if (this.heights?.tileTop && k !== 'rock' && k !== 'mountain') {
      return this.heights.tileTop(x, y);
    }
    return k === 'water' ? WATER_Y : LAND_Y;
  }

  /** The highest solid point of a tile (a rock's or mountain's top), where a bolt lands. */
  topY(x: number, y: number): number {
    if (this.heights?.tileTop) return this.heights.tileTop(x, y);
    const k = this.kind(x, y);
    if (k === 'rock') return LAND_Y + ROCK_H;
    if (k === 'mountain') return LAND_Y + MOUNTAIN_H;
    return this.floorY(x, y);
  }

  /** Whether lightning runs through this tile as drawn now (water or wet ground). */
  conducts(x: number, y: number): boolean {
    const k = this.kind(x, y);
    return k === 'water' || (k === 'ground' && this.wet(x, y) > 0);
  }
}
