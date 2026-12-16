import { describe, expect, it } from 'vitest';
import type { Intent } from '../rules/types';
import { boardQuery } from './board-query';
import {
  type Attacker,
  CATCH,
  CHAIN,
  DIG,
  type DragMark,
  FROST,
  intentDrag,
  intentPointer,
  intentTiles,
  type Pointer,
  SOAK,
} from './intents';
import { BoardModel, newTileView, newUnitView, type UnitView } from './model';

const at = (x: number, y: number, size = 1): Attacker => ({ x, y, size, fx: x, fy: y });
const tiles = (u: Attacker, it: Intent): [number, number, number][] => {
  const out: [number, number, number][] = [];
  intentTiles(u, it, (x, y, f) => out.push([x, y, f]), boardQuery(new BoardModel()));
  return out;
};

describe('intent table', () => {
  it('melee hits one tile and points from the footprint edge', () => {
    const u = at(3, 3, 2);
    expect(tiles(u, { kind: 'melee', dx: 2, dy: 0, damage: 1 })).toEqual([[5, 3, 0]]);
    const p: Pointer = { kind: 'arc', ax: 0, ay: 0, bx: 0, by: 0 };
    expect(intentPointer(u, { kind: 'melee', dx: 2, dy: 0, damage: 1 }, p)).toBe(true);
    expect(p).toEqual({ kind: 'arrow', ax: 4, ay: 3, bx: 5, by: 3 });
  });

  it('flood hits a 2 x 2 with no pointer', () => {
    const it2: Intent = { kind: 'flood', x: 1, y: 1 };
    expect(tiles(at(0, 0), it2)).toHaveLength(4);
    // A flood soaks its tiles to water (C9): a house on it is hit, a unit takes nothing.
    expect(tiles(at(0, 0), it2).every(([, , f]) => f === (DIG | SOAK))).toBe(true);
    expect(intentPointer(at(0, 0), it2, { kind: 'arrow', ax: 0, ay: 0, bx: 0, by: 0 })).toBe(false);
  });

  it('pull hits the ring around a big footprint', () => {
    expect(tiles(at(2, 2, 2), { kind: 'pull' } as Intent)).toHaveLength(12);
  });

  it('a digging line flags its tiles', () => {
    const hit = tiles(at(1, 1), { kind: 'line', dir: 'E', length: 3, damage: 1, dig: true });
    expect(hit).toEqual([
      [2, 1, DIG],
      [3, 1, DIG],
      [4, 1, DIG],
    ]);
  });

  it('an unknown kind still shows the tiles it names', () => {
    const odd = { kind: 'drag', tiles: [{ x: 2, y: 2 }], x: 5, y: 5 } as unknown as Intent;
    expect(tiles(at(0, 0), odd)).toEqual([
      [5, 5, 0],
      [2, 2, 0],
    ]);
  });
});

describe('boss intents', () => {
  const mk = (): BoardModel => {
    const m = new BoardModel();
    m.w = 8;
    m.h = 8;
    m.tiles = [];
    for (let i = 0; i < 64; i++) m.tiles.push(newTileView());
    return m;
  };
  const put = (m: BoardModel, id: string, def: string, x: number, y: number, size: 1 | 2 = 1) => {
    const u: UnitView = newUnitView(id);
    u.def = def as UnitView['def'];
    u.x = x;
    u.y = y;
    u.size = size;
    u.side = def === 'wren' ? 'wright' : 'drowned';
    m.units.push(u);
    return u;
  };
  const tilesOn = (m: BoardModel, u: Attacker, it: Intent) => {
    const out: [number, number, number][] = [];
    intentTiles(u, it, (x, y, f) => out.push([x, y, f]), boardQuery(m));
    return out;
  };
  const mark = (): DragMark => ({
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    want: 0,
    steps: 0,
    resisted: 0,
    bump: 0,
    bx: 0,
    by: 0,
    fall: 0,
  });
  const chain: Intent = { kind: 'line', dir: 'E', length: 4, damage: 0, dig: false, drag: 2 };

  it('the chain stops on the first unit it catches and drags it toward the Anchor', () => {
    const m = mk();
    put(m, 'a', 'anchor', 0, 3, 2);
    put(m, 'w', 'wren', 4, 3);
    const u = at(0, 3, 2);
    expect(tilesOn(m, u, chain)).toEqual([
      [2, 3, CHAIN],
      [3, 3, CHAIN],
      [4, 3, CHAIN | CATCH],
    ]);
    const d = mark();
    expect(intentDrag(u, chain, boardQuery(m), d)).toBe(true);
    // Two tiles west: (3, 3), then (2, 3), next to the Anchor; no bump.
    expect(d).toMatchObject({ x: 4, y: 3, dx: -1, dy: 0, steps: 2, bump: 0, resisted: 0 });
  });

  it('a short gap ends in a bump against the Anchor; a house catches the chain', () => {
    const m = mk();
    put(m, 'a', 'anchor', 0, 3, 2);
    put(m, 'w', 'wren', 3, 3);
    const d = mark();
    expect(intentDrag(at(0, 3, 2), chain, boardQuery(m), d)).toBe(true);
    expect(d).toMatchObject({ steps: 1, bump: 1, bx: 1, by: 3 });

    const h = mk();
    put(h, 'a', 'anchor', 0, 3, 2);
    h.tile(3, 3)!.kind = 'house';
    expect(tilesOn(h, at(0, 3, 2), chain).at(-1)).toEqual([3, 3, CHAIN | CATCH]);
    expect(intentDrag(at(0, 3, 2), chain, boardQuery(h), mark())).toBe(false);
  });

  it('a braced unit is caught but not moved', () => {
    const m = mk();
    put(m, 'a', 'anchor', 0, 3, 2);
    put(m, 's', 'shellback', 5, 3);
    const d = mark();
    expect(intentDrag(at(0, 3, 2), chain, boardQuery(m), d)).toBe(true);
    expect(d).toMatchObject({ resisted: 1, steps: 0 });
  });

  it('a two-way chain draws both lanes, each to its own catch, and shows a fall', () => {
    // Blowhole (R-12.26): the Anchor at (3, 3), a chasm at (5, 3), a house at (1, 3).
    const m = mk();
    put(m, 'a', 'anchor', 3, 3, 2);
    m.tile(5, 3)!.kind = 'chasm';
    m.tile(1, 3)!.kind = 'house';
    put(m, 'w', 'wren', 6, 3);
    const u = at(3, 3, 2);
    const both = { ...chain, damage: 1, both: true } as Intent;
    expect(tilesOn(m, u, both)).toEqual([
      [5, 3, CHAIN],
      [6, 3, CHAIN | CATCH],
      [2, 3, CHAIN],
      [1, 3, CHAIN | CATCH],
    ]);
    const q = boardQuery(m);
    const d = mark();
    expect(intentDrag(u, both, q, d, 0)).toBe(true);
    expect(d).toMatchObject({ x: 6, y: 3, steps: 1, fall: 1 });
    // The west lane catches a house: hit, nothing dragged; but it has its own pointer.
    expect(intentDrag(u, both, q, mark(), 1)).toBe(false);
    const p: Pointer = { kind: 'arc', ax: 0, ay: 0, bx: 0, by: 0 };
    expect(intentPointer(u, both, p, 1)).toBe(true);
    expect(p).toMatchObject({ ax: 3, ay: 3, bx: 2, by: 3 });
    // A one-way line has no second lane.
    expect(intentPointer(u, chain, p, 1)).toBe(false);
  });

  it('a frost flood flags its 2 x 2 cold', () => {
    const m = mk();
    const hit = tilesOn(m, at(0, 0), { kind: 'flood', x: 2, y: 2, frost: true });
    expect(hit).toHaveLength(4);
    expect(hit.every(([, , f]) => f === FROST)).toBe(true);
  });

  it('a conductive boss on water shows it conducts; frozen or dry, it does not', () => {
    const m = mk();
    const q = boardQuery(m);
    const d = put(m, 'd', 'dredger', 2, 2, 2);
    expect(q.conducting(d)).toBe(false);
    m.tile(2, 2)!.kind = 'water';
    expect(q.conducting(d)).toBe(true);
    d.frozen = true;
    expect(q.conducting(d)).toBe(false);
    const anchor = put(m, 'a', 'anchor', 5, 5, 2);
    m.tile(5, 5)!.kind = 'water';
    expect(q.conducting(anchor)).toBe(false);
  });
});
