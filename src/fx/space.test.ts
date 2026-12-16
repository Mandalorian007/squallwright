import { describe, expect, it } from 'vitest';
import type { BattleState, Tile } from '../rules/types';
import { BoardSpace, LAND_Y, ROCK_H, WATER_Y } from './space';

function battle(rows: string[]): BattleState {
  const tiles: Tile[] = [];
  const kinds: Record<string, Tile['kind']> = {
    g: 'ground',
    w: 'water',
    r: 'rock',
    c: 'chasm',
    h: 'house',
    i: 'ice',
    d: 'ground',
  };
  for (const row of rows)
    for (const ch of row)
      tiles.push({ kind: kinds[ch] ?? 'ground', wet: ch === 'd' ? 2 : 0, hits: 0 });
  return { width: rows[0]!.length, height: rows.length, tiles } as BattleState;
}

describe('BoardSpace', () => {
  it('centres the board on the origin, rows along z', () => {
    const s = new BoardSpace();
    s.sync(battle(['gg', 'gg']));
    expect(s.wx(0)).toBe(-0.5);
    expect(s.wx(1)).toBe(0.5);
    expect(s.wz(0)).toBe(-0.5);
  });

  it('puts water lower than land and rocks above it', () => {
    const s = new BoardSpace();
    s.sync(battle(['gw', 'rd']));
    expect(s.floorY(0, 0)).toBe(LAND_Y);
    expect(s.floorY(1, 0)).toBe(WATER_Y);
    expect(s.topY(0, 1)).toBe(LAND_Y + ROCK_H);
    expect(s.conducts(1, 0)).toBe(true);
    expect(s.conducts(1, 1)).toBe(true);
    expect(s.conducts(0, 0)).toBe(false);
  });

  it('reports a kind change once', () => {
    const s = new BoardSpace();
    const b = battle(['gw', 'gg']);
    expect(s.sync(b)).toBe(true);
    expect(s.sync(b)).toBe(false);
    b.tiles[1] = { kind: 'ice', wet: 0, hits: 0 };
    expect(s.sync(b)).toBe(true);
    expect(s.conducts(1, 0)).toBe(false);
  });

  it('uses the board heights when the layer offers them', () => {
    const s = new BoardSpace({ tileTop: (x) => x * 0.3 });
    s.sync(battle(['gg', 'gg']));
    expect(s.floorY(1, 0)).toBeCloseTo(0.3);
  });

  it('treats off-board points as chasm', () => {
    const s = new BoardSpace();
    s.sync(battle(['g']));
    expect(s.kind(-1, 0)).toBe('chasm');
  });
});
