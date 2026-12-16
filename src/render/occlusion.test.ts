import { describe, expect, it } from 'vitest';
import type { TileKind } from '../rules/types';
import { boardQuery } from './board-query';
import { BoardModel, newTileView, newUnitView, type UnitView } from './model';
import { Occlusion, type UnitBox } from './occlusion';

const PITCH = (30 * Math.PI) / 180;

function board(houses: [number, number][], kind: TileKind = 'house'): BoardModel {
  const m = new BoardModel();
  m.w = 8;
  m.h = 8;
  m.tiles = [];
  for (let i = 0; i < 64; i++) m.tiles.push(newTileView());
  for (const [x, y] of houses) m.tiles[y * 8 + x]!.kind = kind;
  return m;
}

function unit(m: BoardModel, id: string, x: number, y: number, side: 'wright' | 'drowned') {
  const u: UnitView = newUnitView(id);
  u.x = x;
  u.y = y;
  u.side = side;
  u.size = 1;
  u.alpha = 1;
  m.units.push(u);
  return u;
}

/** Boxes: wrights 1.15 tall, Drowned 0.6, both 0.35 wide. */
const box = (u: UnitView, out: UnitBox): boolean => {
  out.cx = u.x - 3.5;
  out.cz = u.y - 3.5;
  out.r = 0.35;
  out.y0 = 0;
  out.y1 = u.side === 'wright' ? 1.15 : 0.6;
  return true;
};

const settle = (o: Occlusion): void => {
  for (let i = 0; i < 10; i++) o.update(0.05, PITCH, box, null);
};

describe('occlusion', () => {
  it('fades a house in front of a unit, not one behind it', () => {
    const m = board([
      [4, 4],
      [2, 2],
    ]);
    unit(m, 'b', 3, 3, 'drowned');
    const o = new Occlusion(m, boardQuery(m));
    settle(o);
    expect(o.tileFade[4 * 8 + 4]).toBe(1);
    expect(o.tileFade[2 * 8 + 2]).toBe(0);
  });

  it('fades a mountain in front of a threatened tile', () => {
    const m = board([[3, 4]], 'mountain');
    const b = unit(m, 'b', 0, 0, 'drowned');
    b.intent = { kind: 'lob', x: 3, y: 3, damage: 1 };
    const o = new Occlusion(m, boardQuery(m));
    settle(o);
    expect(o.tileFade[4 * 8 + 3]).toBe(1);
  });

  it('fades a wright standing in front of a beetle', () => {
    const m = board([]);
    unit(m, 'b', 3, 3, 'drowned');
    unit(m, 'w', 4, 4, 'wright');
    const o = new Occlusion(m, boardQuery(m));
    settle(o);
    expect(o.unitFade[1]).toBe(1);
    expect(o.unitFade[0]).toBe(0);
  });

  it('leaves a clear board alone, and stops while seeing through', () => {
    const m = board([[4, 4]]);
    unit(m, 'b', 3, 3, 'drowned');
    const o = new Occlusion(m, boardQuery(m));
    settle(o);
    o.enabled = false;
    settle(o);
    expect(o.tileFade[4 * 8 + 4]).toBe(0);
    const clear = board([[0, 7]]);
    unit(clear, 'b', 3, 3, 'drowned');
    const o2 = new Occlusion(clear, boardQuery(clear));
    settle(o2);
    expect(Math.max(...o2.tileFade)).toBe(0);
  });
});
