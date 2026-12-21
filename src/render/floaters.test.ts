// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState } from '../rules/types';
import { Floaters, POP_STAGGER, type PopKind, popBox } from './floaters';
import { BoardModel, newTileView, newUnitView } from './model';
import { DEATH, HIT_STOP, Playback, RIBBON_HOLD } from './playback';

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
    expect(secs).toBeLessThan(DEATH.sunk + HIT_STOP / 2);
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

describe('a boss kill does not pile its floaters up (final5)', () => {
  // The Dredger falls to a Gust: -2, BUMP!, -2, SUNK!, -1, SUNK!, COMBO!, SAVED!, all inside a second.
  const BURST: [PopKind, string, number, number, number, number][] = [
    ['dmg', '-2', 1, 4, 1, 0],
    ['bump', 'BUMP!', 1, 3.5, 0.9, 0.3],
    ['dmg', '-2', 1, 4, 1, 0.5],
    ['sunk', 'SUNK!', 1, 4, 1.3, 0.55],
    ['dmg', '-1', 1, 3, 1.4, 0.6],
    ['sunk', 'SUNK!', 1, 3, 1.7, 0.75],
    ['combo', 'COMBO!', 1, 3, 2.3, 0.87],
    ['saved', 'SAVED!', 1, 6, 1.1, 0.9],
  ];
  function run() {
    const parent = document.createElement('div');
    const juice = new Floaters(parent, (x, y, h, out) => {
      out.px = 200 + (x - y) * 40;
      out.py = 300 + (x + y) * 22 - h * 36;
      return true;
    });
    for (const [k, w, x, y, h, d] of BURST) juice.pop(k, w, x, y, h, d);
    const shown = new Map<number, number>(); // pool slot -> first frame time on screen
    const boxes: { t: number; text: string; l: number; r: number; top: number; bot: number }[][] =
      [];
    for (let t = 0; t < 4; t += 1 / 60) {
      juice.update(1 / 60);
      juice.frame();
      const now: (typeof boxes)[number] = [];
      parent.querySelectorAll<HTMLElement>('.sw-pop').forEach((el, i) => {
        if (el.hidden) return;
        if (!shown.has(i)) shown.set(i, t);
        const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform);
        if (!m) return;
        const text = el.textContent ?? '';
        const kind = BURST.find((b) => b[1] === text)![0];
        const { w, h } = popBox(kind, text);
        const x = Number(m[1]);
        const y = Number(m[2]);
        now.push({ t, text, l: x - w / 2, r: x + w / 2, top: y - h, bot: y });
      });
      boxes.push(now);
    }
    return { shown, boxes };
  }

  it('shows every pop, and no two on screen at once share any pixels', () => {
    const { shown, boxes } = run();
    expect(shown.size).toBe(BURST.length);
    for (const frame of boxes) {
      for (let a = 0; a < frame.length; a++) {
        for (let b = a + 1; b < frame.length; b++) {
          const p = frame[a]!;
          const q = frame[b]!;
          const apart = p.r <= q.l || q.r <= p.l || p.bot <= q.top || q.bot <= p.top;
          expect(apart, `${p.text} / ${q.text} at ${p.t.toFixed(2)}s`).toBe(true);
        }
      }
    }
  });

  it('staggers pops that would start together near one unit', () => {
    const { shown } = run();
    const starts = [...shown.values()].sort((a, b) => a - b);
    // The first two (-2 at 0, BUMP! at 0.3) are already apart; the clustered tail is spread out.
    for (let i = 1; i < starts.length; i++)
      expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(POP_STAGGER - 0.02);
  });
});

describe('impact7 playback', () => {
  it('every damaging hit stops the board, scaled, and the stop holds the clock', async () => {
    const { Impact } = await import('./impact');
    const m = new BoardModel();
    const u = newUnitView('d1');
    m.units.push(u);
    m.byId.set('d1', u);
    const im = new Impact();
    const pb = new Playback(m, im);
    const hit = (amount: number, hpAfter: number): GameEvent => ({
      type: 'damage',
      unit: 'd1',
      at,
      source: 'attack',
      base: amount,
      amount,
      hpBefore: hpAfter + amount,
      hpAfter,
      mods: [],
    });
    const one = pb.play([hit(1, 2)], STATE);
    pb.cancel();
    const three = pb.play([hit(3, 0)], STATE);
    expect(three - one).toBeCloseTo(0.12 - 0.05);
    // The stop fires on the first frame and holds the board.
    pb.update(0.016);
    expect(im.frozen).toBe(true);
  });
});
