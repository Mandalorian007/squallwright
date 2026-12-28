// feel27: the blow that clears the shore lands heavier than any other, and the win has a beat of
// its own (a gold ribbon, the heroes' cheer) before the result opens.
import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState } from '../rules/types';
import type { Floaters } from './floaters';
import { MAX_HOLD } from './impact';
import { BoardModel, newTileView, newUnitView } from './model';
import { FINISH_STOP_MS, JUICE_WORDS, Playback, WIN_BEAT, WIN_RIBBON_MS } from './playback';

function board(foes: string[] = ['d1']) {
  const m = new BoardModel();
  m.w = 4;
  m.h = 4;
  for (let i = 0; i < 16; i++) m.tiles.push(newTileView());
  m.tiles[3 * 4 + 3]!.kind = 'house';
  const wren = newUnitView('wren');
  wren.def = 'wren';
  wren.side = 'wright';
  wren.x = 0;
  wren.y = 3;
  m.units.push(wren);
  m.byId.set(wren.id, wren);
  foes.forEach((id, i) => {
    const b = newUnitView(id);
    b.def = 'beetle';
    b.x = 1 + i;
    b.y = 1;
    m.units.push(b);
    m.byId.set(id, b);
  });
  const pb = new Playback(m);
  const ribbons: { text: string; tone: string; ms: number }[] = [];
  const pushes: number[] = [];
  const kicks: number[] = [];
  pb.juice = {
    pop: () => {},
    ribbon: (text: string, tone: string, ms: number) => ribbons.push({ text, tone, ms }),
  } as unknown as Floaters;
  pb.impact.bind({
    screenDir(dx, dy, out) {
      out.x = dx - dy;
      out.y = (dx + dy) / 2;
    },
    kick: (_dx, _dy, px) => kicks.push(px),
    push: (_x, _y, ms) => pushes.push(ms),
    flash: () => {},
    squash: () => {},
  });
  return { m, pb, wren, ribbons, pushes, kicks };
}

const state = (result: unknown): GameState => ({ battle: { result } }) as unknown as GameState;
const WON = state({ outcome: 'won', reason: 'shoreCleared' });
const OPEN = state(null);

const kill = (unit: string, x: number): GameEvent[] =>
  [
    {
      type: 'damage',
      unit,
      at: { x, y: 1 },
      source: 'bolt',
      base: 1,
      amount: 1,
      hpBefore: 1,
      hpAfter: 0,
      mods: [],
    },
    { type: 'death', unit, at: { x, y: 1 }, side: 'drowned', def: 'beetle' },
  ] as GameEvent[];

/** Run `secs` of frames; returns the longest hit-stop seen pending and the top of wren's hop. */
function run(pb: Playback, secs: number, each?: () => void) {
  let hold = 0;
  for (let t = 0; t < secs; t += 1 / 60) {
    hold = Math.max(hold, pb.impact.pending);
    pb.impact.frame();
    pb.update(1 / 60);
    each?.();
  }
  return hold;
}

describe('feel27: the finishing blow', () => {
  it('the last Drowned down in a won battle stops the board long and pushes the camera in', () => {
    const { pb, pushes } = board();
    pb.play(kill('d1', 1), WON);
    const hold = run(pb, 1.5);
    // A sunk kill alone stops 80 ms; the finisher holds near the cap (sampled a frame in).
    expect(hold).toBeGreaterThan(Math.min(MAX_HOLD, FINISH_STOP_MS / 1000) - 2 / 60);
    expect(pushes.length).toBe(1);
    expect(pushes[0]).toBeGreaterThan(1000);
  });

  it('an ordinary kill, mid-battle, gets neither', () => {
    const { pb, pushes } = board(['d1', 'd2']);
    pb.play(kill('d1', 1), OPEN);
    const hold = run(pb, 1.5);
    expect(hold).toBeLessThan(0.12);
    expect(pushes).toEqual([]);
  });

  it('with two Drowned down in the winning cast, only the last one is the finisher', () => {
    const { pb, pushes } = board(['d1', 'd2']);
    pb.play([...kill('d1', 1), ...kill('d2', 2)], WON);
    run(pb, 2);
    expect(pushes.length).toBe(1);
  });

  it('a win by lasting the turns out has no finisher', () => {
    const { pb, pushes } = board();
    pb.play(kill('d1', 1), state({ outcome: 'won', reason: 'survived' }));
    run(pb, 1.5);
    expect(pushes).toEqual([]);
  });

  it('reduced motion: no stop, no push', () => {
    const { pb, pushes } = board();
    pb.reduced = true;
    pb.play(kill('d1', 1), WON);
    const hold = run(pb, 1.5);
    expect(hold).toBe(0);
    expect(pushes).toEqual([]);
  });
});

describe('feel27: the win beat', () => {
  const won = [{ type: 'battleWon', reason: 'shoreCleared' }] as GameEvent[];

  it('holds the result back for the gold ribbon, and the heroes hop', () => {
    const { pb, wren, ribbons } = board([]);
    const secs = pb.play(won, WON);
    expect(secs).toBeGreaterThanOrEqual(WIN_BEAT);
    expect(ribbons).toEqual([{ text: JUICE_WORDS.townSafe, tone: 'win', ms: WIN_RIBBON_MS }]);
    let top = 0;
    run(pb, 2, () => {
      top = Math.max(top, wren.lift);
    });
    expect(top).toBeGreaterThan(0.15);
    expect(wren.lift).toBeLessThan(0.05); // back down (the idle bob's few hundredths aside)
  });

  it('reduced motion: the ribbon still says it, nobody hops', () => {
    const { pb, wren, ribbons } = board([]);
    pb.reduced = true;
    pb.play(won, WON);
    expect(ribbons.length).toBe(1);
    let top = 0;
    run(pb, 2, () => {
      top = Math.max(top, wren.lift);
    });
    expect(top).toBe(0);
  });
});
