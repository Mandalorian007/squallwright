// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState } from '../rules/types';
import { Floaters, isCallout, MAX_CALLOUTS, POP_STAGGER, type PopKind, popBox } from './floaters';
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
  it('pops the damage number and SHOCKED! on a Bolt kill, and holds for the hit-stop', () => {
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
    expect(secs).toBeGreaterThanOrEqual(HIT_STOP);
    // sync10: the pops wait on the playback clock for the stroke to land (fx/contact).
    let most = 0;
    for (let i = 0; i < 20; i++) {
      pb.update(0.05);
      most = Math.max(most, juice.count());
    }
    expect(most).toBe(2);
    // Run the whole group; the pops start, get their words and are placed.
    for (let i = 0; i < 10; i++) {
      pb.update(0.05);
      juice.update(0.05);
      juice.frame();
    }
    const words = [...parent.querySelectorAll('.sw-pop > span')].map((e) => e.textContent);
    expect(words).toContain('-2');
    // beat9 (critic8 P1): a bolted Drowned was zapped, not sunk.
    expect(words).toContain('SHOCKED!');
    expect(words).not.toContain('SUNK!');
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
    // polish9: one SUNK! and one COMBO! (never a second SUNK! queued behind them).
    expect(juice.count()).toBe(2);
  });

  it('a Bolt chain that kills two says SHOCKED! once, then COMBO! (polish9, beat9)', () => {
    const { pb, juice, parent, m } = board();
    const b2 = newUnitView('d2');
    b2.def = 'beetle';
    b2.x = 2;
    b2.y = 2;
    b2.hp = 2;
    b2.maxHp = 2;
    m.units.push(b2);
    m.byId.set('d2', b2);
    const hit = (unit: string, x: number, y: number): GameEvent => ({
      type: 'damage',
      unit,
      at: { x, y },
      source: 'bolt',
      base: 2,
      amount: 2,
      hpBefore: 2,
      hpAfter: 0,
      mods: [],
    });
    pb.play(
      [
        { type: 'cast', unit: 'wren', ability: 'bolt', target: at, dir: 'E' },
        hit('d1', 1, 1),
        hit('d2', 2, 2),
        { type: 'death', unit: 'd1', at, side: 'drowned', def: 'beetle' },
        { type: 'death', unit: 'd2', at: { x: 2, y: 2 }, side: 'drowned', def: 'beetle' },
      ] as GameEvent[],
      STATE,
    );
    // Each callout as it first shows (a pop element shown again later is a new callout).
    const seen: string[] = [];
    const up = new Set<HTMLElement>();
    for (let t = 0; t < 4; t += 1 / 60) {
      pb.update(1 / 60);
      juice.update(1 / 60);
      juice.frame();
      for (const el of parent.querySelectorAll<HTMLElement>('.sw-pop')) {
        const on = !el.hidden && isCallout(el.dataset.k as PopKind);
        if (on && !up.has(el)) seen.push(el.textContent ?? '');
        if (on) up.add(el);
        else up.delete(el);
      }
    }
    expect(seen).toEqual(['SHOCKED!', 'DOUBLE!']);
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
    // label10 (critic9 P2): one house: SAVED! alone (its small "safe" mark sat under it).
    expect(juice.count()).toBe(1);
  });

  it('a turn that cost a heart never shouts SAVED! (hud13, audit #11)', () => {
    const { pb, juice, beetle, parent } = board();
    beetle.intent = { kind: 'lob', x: 3, y: 3, damage: 1 };
    pb.board = {
      kind: () => 'ground',
      unitAt: () => null,
      resists: () => false,
      flier: () => false,
      eater: () => false,
    };
    pb.play([{ type: 'step', step: 'player', turn: 1 }], STATE);
    pb.play(
      [
        { type: 'step', step: 'drowned', turn: 1 },
        { type: 'houseHit', at: { x: 0, y: 3 }, cause: 'lob', glassBefore: 10, glassAfter: 9 },
      ] as GameEvent[],
      STATE,
    );
    for (let t = 0; t < 3; t += 1 / 60) {
      pb.update(1 / 60);
      juice.update(1 / 60);
    }
    pb.play([{ type: 'step', step: 'surface', turn: 1 }], STATE);
    const kinds: (string | undefined)[] = [];
    for (let t = 0; t < 0.8; t += 1 / 60) {
      juice.update(1 / 60);
      juice.frame();
      kinds.push(
        ...[...parent.querySelectorAll<HTMLElement>('.sw-pop')]
          .filter((el) => !el.hidden)
          .map((el) => el.dataset.k),
      );
    }
    expect(kinds).not.toContain('saved');
    // The house that did come through still gets its quiet "safe" mark.
    expect(kinds).toContain('heal');
  });

  // depth24 (chain-kill peak): the second kill of one action stops ~120 ms, kicks and nudges the
  // camera; reduced motion keeps DOUBLE! and drops the stop. Its whole cost stays under 0.8 s.
  it('the chain-kill peak: a 120 ms stop at full motion, words only under reduced motion', () => {
    const chain = (reduced: boolean) => {
      const { pb, juice, parent, m } = board();
      pb.reduced = reduced;
      juice.reduced = reduced;
      const b2 = newUnitView('d2');
      b2.def = 'beetle';
      b2.x = 2;
      b2.y = 2;
      m.units.push(b2);
      m.byId.set('d2', b2);
      const secs = pb.play(
        [
          { type: 'cast', unit: 'wren', ability: 'bolt', target: at, dir: 'E' },
          { type: 'death', unit: 'd1', at, side: 'drowned', def: 'beetle' },
          { type: 'death', unit: 'd2', at: { x: 2, y: 2 }, side: 'drowned', def: 'beetle' },
        ] as GameEvent[],
        STATE,
      );
      const words: string[] = [];
      for (let t = 0; t < 3; t += 1 / 60) {
        pb.update(1 / 60);
        juice.update(1 / 60);
        juice.frame();
        for (const el of parent.querySelectorAll<HTMLElement>('.sw-pop'))
          if (!el.hidden && !words.includes(el.textContent ?? '')) words.push(el.textContent ?? '');
      }
      return { secs, words };
    };
    const full = chain(false);
    const calm = chain(true);
    expect(full.words).toContain('DOUBLE!');
    expect(calm.words).toContain('DOUBLE!');
    expect(full.secs - calm.secs).toBeGreaterThanOrEqual(0.1);
    expect(full.secs - calm.secs).toBeLessThan(0.8);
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
    ['combo', 'DOUBLE!', 1, 3, 2.3, 0.87],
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

describe('fx8 callouts', () => {
  const words = (parent: HTMLElement) =>
    [...parent.querySelectorAll<HTMLElement>('.sw-pop')]
      .filter((el) => !el.hidden)
      .map((el) => el.textContent);

  it('never shows more than MAX_CALLOUTS callouts at once, and shows them in order', () => {
    const parent = document.createElement('div');
    const juice = new Floaters(parent, (x, y, h, out) => {
      out.px = 200 + (x - y) * 40;
      out.py = 400 + (x + y) * 22 - h * 36;
      return true;
    });
    // An enemy turn's pile: five callouts inside a third of a second, all over the board.
    const pile: [PopKind, string, number, number][] = [
      ['sunk', 'SUNK!', 1, 1],
      ['combo', 'DOUBLE!', 3, 1],
      ['saved', 'SAVED!', 1, 4],
      ['sunk', 'SUNK!', 4, 4],
      ['fell', 'FELL!', 2, 5],
    ];
    for (const [i, [k, w, x, y]] of pile.entries()) juice.pop(k, w, x, y, 1, i * 0.08);
    const first = new Map<string, number>();
    let most = 0;
    for (let t = 0; t < 8; t += 1 / 60) {
      juice.update(1 / 60);
      juice.frame();
      most = Math.max(most, juice.callouts());
      parent.querySelectorAll<HTMLElement>('.sw-pop').forEach((el, i) => {
        if (!el.hidden && !first.has(`${i}`)) first.set(`${i}`, t);
      });
    }
    expect(most).toBeLessThanOrEqual(MAX_CALLOUTS);
    expect(first.size).toBe(pile.length); // every one gets its turn
    const starts = [...first.entries()].sort((a, b) => Number(a[0]) - Number(b[0]));
    for (let i = 1; i < starts.length; i++)
      expect(starts[i]![1]).toBeGreaterThanOrEqual(starts[i - 1]![1]);
    expect(words(parent)).toEqual([]); // all gone in the end
  });

  it('a callout lifts over a kill number, but never into the sky (polish9, label10)', () => {
    const parent = document.createElement('div');
    Object.defineProperty(parent, 'clientWidth', { value: 390 });
    Object.defineProperty(parent, 'clientHeight', { value: 844 });
    const juice = new Floaters(parent, (x, y, h, out) => {
      out.px = 200 + (x - y) * 40;
      out.py = 400 + (x + y) * 22 - h * 36;
      return true;
    });
    Object.defineProperty(juice.host, 'clientWidth', { value: 390 });
    Object.defineProperty(juice.host, 'clientHeight', { value: 844 });
    // A Bolt's kill: the gold -3 over the head, then SUNK! a beat later on the same unit.
    juice.pop('dmg', '-3', 2, 2, 1.05, 0, { size: 3, kill: true });
    juice.pop('sunk', 'SUNK!', 2, 2, 1.2, 0.3);
    const anchor = 400 + 4 * 22 - 1.2 * 36;
    let sunkY = Number.NaN;
    for (let t = 0; t < 1.5 && Number.isNaN(sunkY); t += 1 / 60) {
      juice.update(1 / 60);
      juice.frame();
      for (const el of parent.querySelectorAll<HTMLElement>('.sw-pop')) {
        if (el.hidden || el.textContent !== 'SUNK!') continue;
        const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform);
        if (m) sunkY = Number(m[2]);
      }
    }
    expect(Number.isNaN(sunkY)).toBe(false);
    // label10 (critic9 P1): it lifts over the number (above the action, never stamped down over
    // the board), but at most two lines up: never a stray word in the sky.
    expect(sunkY).toBeLessThan(anchor - 1);
    expect(sunkY).toBeGreaterThanOrEqual(anchor - 2 * 66 - 1);
  });

  it('isCallout covers the slam words only', () => {
    for (const k of ['sunk', 'combo', 'saved', 'shatter', 'fell', 'alarm'] as PopKind[])
      expect(isCallout(k)).toBe(true);
    expect(isCallout('dmg')).toBe(false);
  });

  it('a non-lethal shatter calls ICE SHATTERS! +2 next to its number', () => {
    const { pb, juice, parent } = board();
    pb.play(
      [
        {
          type: 'damage',
          unit: 'd1',
          at,
          source: 'bolt',
          base: 1,
          amount: 1,
          hpBefore: 2,
          hpAfter: 1,
          mods: ['shatter'],
        },
      ] as GameEvent[],
      STATE,
    );
    for (let i = 0; i < 20; i++) {
      pb.update(0.05);
      juice.update(0.05);
      juice.frame();
    }
    const seen = [...parent.querySelectorAll('.sw-pop > span')].map((e) => e.textContent);
    expect(seen).toContain('-1');
    expect(seen).toContain('ICE SHATTERS! +2');
  });

  it('a unit blown off the edge calls OFF THE EDGE! (the first of a battle: hook28), never SUNK!', () => {
    const { pb, juice, parent, beetle } = board();
    beetle.x = 3;
    beetle.y = 1;
    pb.play(
      [
        { type: 'cast', unit: 'wren', ability: 'gust', target: { x: 3, y: 1 }, dir: 'E' },
        {
          type: 'push',
          unit: 'd1',
          from: { x: 2, y: 1 },
          to: { x: 3, y: 1 },
          dir: 'E',
          cause: 'gust',
        },
        { type: 'fall', unit: 'd1', at: { x: 3, y: 1 } },
        { type: 'death', unit: 'd1', at: { x: 3, y: 1 }, side: 'drowned', def: 'beetle' },
      ] as GameEvent[],
      STATE,
    );
    for (let i = 0; i < 40; i++) {
      pb.update(0.05);
      juice.update(0.05);
      juice.frame();
    }
    const seen = [...parent.querySelectorAll('.sw-pop > span')].map((e) => e.textContent);
    expect(seen).toContain('OFF THE EDGE!');
    expect(seen).not.toContain('FELL!');
    expect(seen).not.toContain('SUNK!');
  });
});
