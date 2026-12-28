import { describe, expect, it } from 'vitest';
import type { TileKind } from '../rules/types';
import { boardQuery } from './board-query';
import { BoardModel, newTileView, newUnitView, type UnitView } from './model';
import { nudgeX, nudgeZ, stepNudges } from './nudge';
import { Occlusion, previewTouched, type UnitBox } from './occlusion';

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

  it('fades a wright in front of a beetle only while the beetle is the subject (polish7)', () => {
    const m = board([]);
    unit(m, 'b', 3, 3, 'drowned');
    unit(m, 'w', 4, 4, 'wright');
    const o = new Occlusion(m, boardQuery(m));
    settle(o);
    // Nothing aimed at, nothing previewed: no unit fades (the x-ray shows the beetle).
    expect(o.unitFade[1]).toBe(0);
    o.keepTiles = [{ x: 3, y: 3 }];
    settle(o);
    expect(o.unitFade[1]).toBe(1);
    expect(o.unitFade[0]).toBe(0);
    o.keepTiles = null;
    o.keepIds = new Set(['b']);
    settle(o);
    expect(o.unitFade[1]).toBe(1);
  });

  it('fades a wright that hides only a corner of an aimed-at crab (critic5)', () => {
    const m = board([]);
    unit(m, 'c', 3, 3, 'drowned');
    // Off to one side: her robe covers only a corner of the crab (about a sixth of it).
    unit(m, 'w', 4.6, 3.4, 'wright');
    const o = new Occlusion(m, boardQuery(m));
    o.keepIds = new Set(['c']);
    settle(o);
    expect(o.unitFade[1]).toBe(1);
    expect(o.unitFade[0]).toBe(0);
  });

  it('never fades the picked wright, even in front of an aimed-at unit', () => {
    const m = board([]);
    unit(m, 'b', 3, 3, 'drowned');
    unit(m, 'w', 4, 4, 'wright');
    const o = new Occlusion(m, boardQuery(m));
    o.keepTiles = [{ x: 3, y: 3 }];
    o.keepSelf = 'w';
    settle(o);
    expect(o.unitFade[1]).toBe(0);
  });

  it('leaves idle wrights side by side solid: only a real stack ghosts (readable1)', () => {
    // Wren at (0,6), Hesper at (1,6): orthogonal neighbours, side by side on screen.
    const m = board([]);
    unit(m, 'wren', 0, 6, 'wright');
    unit(m, 'hesper', 1, 6, 'wright');
    unit(m, 'osric', 2, 6, 'wright');
    const o = new Occlusion(m, boardQuery(m));
    settle(o);
    expect([...o.unitFade.slice(0, 3)]).toEqual([0, 0, 0]);
  });

  it('ghosts a wright standing in front of another wright while idle, never the picked one (glyph9)', () => {
    // Wren at (0,6) and Osric at (1,7): the same screen column, Osric in front (critic8).
    const m = board([]);
    unit(m, 'wren', 0, 6, 'wright');
    unit(m, 'osric', 1, 7, 'wright');
    unit(m, 'b', 5, 2, 'drowned');
    const o = new Occlusion(m, boardQuery(m));
    settle(o);
    expect(o.unitFade[1]).toBe(1);
    expect(o.unitFade[0]).toBe(0);
    // Picking Osric: he never fades.
    o.keepSelf = 'osric';
    settle(o);
    expect(o.unitFade[1]).toBe(0);
    o.keepSelf = 'wren';
    settle(o);
    expect(o.unitFade[1]).toBe(1);
    // Armed or previewing: polish7's subjects rule alone (Wren is no subject here).
    o.keepSelf = null;
    o.keepTiles = [{ x: 5, y: 5 }];
    settle(o);
    expect(o.unitFade[1]).toBe(0);
    // A Drowned never fades for an idle wright.
    const d = board([]);
    unit(d, 'wren', 0, 6, 'wright');
    unit(d, 'crab', 1, 7, 'drowned');
    const o2 = new Occlusion(d, boardQuery(d));
    settle(o2);
    expect(o2.unitFade[1]).toBe(0);
  });

  it('never ghosts a unit for an empty tile the armed ability can target (camera17)', () => {
    const m = board([[3, 4]]);
    unit(m, 'w', 4, 4, 'wright');
    const o = new Occlusion(m, boardQuery(m));
    o.keepTiles = [{ x: 3, y: 3 }];
    settle(o);
    expect(o.unitFade[0]).toBe(0);
  });

  it('never fades a unit for a house, an intent tile or a spawn mark', () => {
    const m = board([[3, 3]]);
    unit(m, 'w', 4, 4, 'wright');
    const b = unit(m, 'b', 0, 2, 'drowned');
    b.intent = { kind: 'lob', x: 2, y: 2, damage: 1 };
    m.spawns = [{ x: 3, y: 2 } as (typeof m.spawns)[number]];
    const o = new Occlusion(m, boardQuery(m));
    settle(o);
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

  it('never fades a unit the armed ability can target, or one the preview touches', () => {
    const m = board([]);
    unit(m, 'w', 3, 3, 'wright');
    unit(m, 'b', 4, 4, 'drowned');
    const o = new Occlusion(m, boardQuery(m));
    // A tall wright behind a beetle: the beetle in front fades.
    const tall = (u: UnitView, out: UnitBox): boolean => {
      box(u, out);
      out.y1 = u.side === 'wright' ? 1.6 : 0.9;
      return true;
    };
    // Aiming at the wright behind: the beetle in front fades.
    o.keepIds = new Set(['w']);
    o.update(0.05, PITCH, tall, null);
    expect(o.unitFade[1]).toBe(1);
    // Aiming at the beetle as well keeps it solid.
    o.keepTiles = [{ x: 4, y: 4 }];
    o.update(0.05, PITCH, tall, null);
    expect(o.unitFade[1]).toBe(0);
    o.keepTiles = null;
    o.keepIds = new Set(['w', 'b']);
    o.update(0.05, PITCH, tall, null);
    expect(o.unitFade[1]).toBe(0);
    o.keepIds = new Set(['w']);
    o.update(0.05, PITCH, tall, null);
    expect(o.unitFade[1]).toBe(1);
  });

  it('lists the units a preview hurts, moves, freezes or removes', () => {
    const m = board([]);
    const a = unit(m, 'a', 1, 1, 'drowned');
    a.hp = 2;
    const b = unit(m, 'b', 2, 2, 'drowned');
    b.hp = 2;
    const c = unit(m, 'c', 3, 3, 'drowned');
    c.hp = 2;
    const d = unit(m, 'd', 4, 4, 'drowned');
    d.hp = 2;
    const e = unit(m, 'e', 5, 5, 'drowned');
    e.hp = 2;
    const after = [
      { id: 'a', hp: 2, x: 1, y: 1, frozen: false },
      { id: 'b', hp: 1, x: 2, y: 2, frozen: false },
      { id: 'c', hp: 2, x: 3, y: 4, frozen: false },
      { id: 'd', hp: 2, x: 4, y: 4, frozen: true },
    ];
    expect([...previewTouched(m.units, after)].sort()).toEqual(['b', 'c', 'd', 'e']);
    expect(previewTouched(m.units, undefined).size).toBe(0);
  });

  it('fades terrain, never a unit, for a tutorial cue tile', () => {
    const m = board([[4, 5]]);
    unit(m, 'w', 4, 4, 'wright');
    const o = new Occlusion(m, boardQuery(m));
    for (let i = 0; i < 10; i++) o.update(0.05, PITCH, box, [{ x: 3, y: 3 }]);
    expect(o.unitFade[0]).toBe(0);
    // camera17: nor as an empty legal target (the wright stays solid; the tile takes a tap).
    o.keepTiles = [{ x: 3, y: 3 }];
    o.update(0.05, PITCH, box, null);
    expect(o.unitFade[0]).toBe(0);
  });

  it('hero30: an idle wright that only clips the one behind stays solid (landscape B3 start)', () => {
    // Osric at (1,5), Hesper at (3,7): the same screen column, two rows nearer. At a low
    // (landscape) pitch her hat reaches his feet: a clip, not a stack.
    const LOW = (22 * Math.PI) / 180;
    const m = board([]);
    unit(m, 'osric', 1, 5, 'wright');
    unit(m, 'hesper', 3, 7, 'wright');
    const o = new Occlusion(m, boardQuery(m));
    for (let i = 0; i < 10; i++) o.update(0.05, LOW, box, null);
    expect([...o.unitFade.slice(0, 2)]).toEqual([0, 0]);
    // One row nearer in the same column is a real stack: she ghosts, as before.
    m.units[1]!.x = 2;
    m.units[1]!.y = 6;
    for (let i = 0; i < 10; i++) o.update(0.05, LOW, box, null);
    expect(o.unitFade[1]).toBe(1);
  });
});

// daily31 (panel23g-b: "Hesper drew as a flat disc" on Daily #14 T3 with Osric picked): that was
// glyph9's idle ghost. She stood straight in front of Wren, so her model faded and only her base
// ring and hat tip showed. Two heroes a tile apart in one column now step apart (nudge.ts), so
// neither hides the other and neither fades.
describe('daily31: heroes one behind the other step apart, and neither ghosts', () => {
  const stepped = (u: UnitView, out: UnitBox): boolean => {
    box(u, out);
    out.cx += nudgeX(u.nudge);
    out.cz += nudgeZ(u.nudge);
    return true;
  };

  it('at the upright and at the low camera, whoever is picked', () => {
    for (const pitch of [(62 * Math.PI) / 180, PITCH]) {
      const m = board([]);
      unit(m, 'wren', 3, 3, 'wright');
      unit(m, 'hesper', 4, 4, 'wright');
      unit(m, 'osric', 6, 1, 'wright');
      const o = new Occlusion(m, boardQuery(m));
      // As the report had it: with no step aside she ghosts (a low camera's stack).
      o.keepSelf = 'osric';
      for (let i = 0; i < 10; i++) o.update(0.05, pitch, stepped, null);
      if (pitch === PITCH) expect(o.unitFade[1]).toBe(1);
      for (let i = 0; i < 80; i++) stepNudges(m.units, 1 / 20);
      for (const self of ['osric', 'wren', 'hesper', null]) {
        o.keepSelf = self;
        for (let i = 0; i < 10; i++) o.update(0.05, pitch, stepped, null);
        expect([...o.unitFade.slice(0, 3)]).toEqual([0, 0, 0]);
      }
      // Boxed in, they part only a little (a third of the way): still no ghost.
      m.units[0]!.nudge = -0.06;
      m.units[1]!.nudge = 0.07;
      o.keepSelf = 'osric';
      for (let i = 0; i < 10; i++) o.update(0.05, pitch, stepped, null);
      expect([...o.unitFade.slice(0, 3)]).toEqual([0, 0, 0]);
    }
  });
});
