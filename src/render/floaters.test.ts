// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState } from '../rules/types';
import { Floaters } from './floaters';
import { BoardModel, newTileView, newUnitView } from './model';
import { HIT_STOP, Playback, RIBBON_HOLD } from './playback';

function board() {
  const m = new BoardModel();
  m.w = 4;
  m.h = 4;
  for (let i = 0; i < 16; i++) m.tiles.push(newTileView());
  m.tiles[3 * 4 + 3]!.kind = 'house';
  const beetle = newUnitView('d1');
  beetle.def = 'beetle';
  beetle.x = 1;
  beetle.y = 1;
  beetle.hp = 2;
  beetle.maxHp = 2;
  const wren = newUnitView('wren');
  wren.side = 'wright';
  wren.x = 0;
  wren.y = 0;
  for (const u of [beetle, wren]) {
    m.units.push(u);
    m.byId.set(u.id, u);
  }
  const parent = document.createElement('div');
  const juice = new Floaters(parent, (x, y, _h, out) => {
    out.px = x * 10;
    out.py = y * 10;
    return true;
  });
  const pb = new Playback(m);
  pb.juice = juice;
  return { m, pb, juice, parent, beetle, wren };
}

const STATE = { battle: null } as unknown as GameState;
const at = { x: 1, y: 1 };

describe('juice playback', () => {
  it('pops the damage number and SUNK! on a kill, and holds for the hit-stop', () => {
    const { pb, juice, parent } = board();
    const ev: GameEvent[] = [
      {
        type: 'damage',
        unit: 'd1',
        at,
        source: 'bolt',
        base: 2,
        amount: 2,
        hpBefore: 2,
        hpAfter: 0,
        mods: [],
      },
      { type: 'death', unit: 'd1', at, side: 'drowned', def: 'beetle' },
    ];
    const secs = pb.play(ev, STATE);
    expect(juice.count()).toBe(2);
    expect(secs).toBeGreaterThanOrEqual(HIT_STOP);
    // Run the whole group; the pops start, get their words and are placed.
    for (let i = 0; i < 10; i++) {
      pb.update(0.05);
      juice.update(0.05);
      juice.frame();
    }
    const words = [...parent.querySelectorAll('.sw-pop > span')].map((e) => e.textContent);
    expect(words).toContain('-2');
    expect(words).toContain('SUNK!');
  });

  it('calls COMBO! when one action sinks two', () => {
    const { pb, juice, m } = board();
    const b2 = newUnitView('d2');
    b2.x = 2;
    b2.y = 2;
    m.units.push(b2);
    m.byId.set('d2', b2);
    pb.play(
      [
        { type: 'cast', unit: 'wren', ability: 'bolt', target: at, dir: 'E' },
        { type: 'death', unit: 'd1', at, side: 'drowned', def: 'beetle' },
        { type: 'death', unit: 'd2', at: { x: 2, y: 2 }, side: 'drowned', def: 'beetle' },
      ] as GameEvent[],
      STATE,
    );
    // Two SUNK! and one COMBO!.
    expect(juice.count()).toBe(3);
  });

  it('SAVED! over an aimed house that comes through unhurt', () => {
    const { pb, juice, beetle } = board();
    beetle.intent = { kind: 'lob', x: 3, y: 3, damage: 1 };
    pb.board = {
      kind: () => 'ground',
      unitAt: () => null,
      resists: () => false,
      flier: () => false,
      eater: () => false,
    };
    const drowned = pb.play([{ type: 'step', step: 'drowned', turn: 1 }], STATE);
    expect(drowned).toBeGreaterThanOrEqual(RIBBON_HOLD);
    pb.play([{ type: 'step', step: 'player', turn: 1 }], STATE);
    expect(juice.count()).toBe(0);
    pb.play([{ type: 'step', step: 'surface', turn: 1 }], STATE);
    expect(juice.count()).toBe(1);
  });

  it('reduced motion keeps the numbers and drops the hit-stop', () => {
    const { pb, juice } = board();
    pb.reduced = true;
    juice.reduced = true;
    const secs = pb.play(
      [{ type: 'death', unit: 'd1', at, side: 'drowned', def: 'beetle' }] as GameEvent[],
      STATE,
    );
    expect(juice.count()).toBe(1);
    expect(secs).toBeLessThan(0.4 + HIT_STOP / 2);
  });

  it('a still frame writes nothing', () => {
    const { juice, parent } = board();
    juice.pop('dmg', '-1', 1, 1);
    juice.update(0.01);
    juice.frame();
    const el = parent.querySelector('.sw-pop') as HTMLElement;
    const before = el.style.transform;
    juice.frame();
    expect(el.style.transform).toBe(before);
  });
});
