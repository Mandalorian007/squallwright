// hook28: Gust's and Rime's signature moments. The first Drowned the player sends over an edge or
// into a chasm in a battle, and the first shatter, each get a short slow-down, a push-in and a
// sound of their own, once per battle. Reduced motion keeps the words and drops the motion.
import { afterEach, describe, expect, it } from 'vitest';
import { bindStings } from '../audio/stings';
import type { GameEvent, GameState } from '../rules/types';
import type { Floaters } from './floaters';
import { Impact, MAX_SLOW, SLOW_K } from './impact';
import { BoardModel, newTileView, newUnitView } from './model';
import { JUICE_WORDS, Playback, SIG_PUSH_MS } from './playback';

let unbind: (() => void) | null = null;
afterEach(() => {
  unbind?.();
  unbind = null;
});

function board(foes: string[] = ['d1', 'd2', 'd3']) {
  const m = new BoardModel();
  m.w = 4;
  m.h = 4;
  for (let i = 0; i < 16; i++) m.tiles.push(newTileView());
  const osric = newUnitView('osric');
  osric.def = 'osric';
  osric.side = 'wright';
  osric.x = 0;
  osric.y = 3;
  m.units.push(osric);
  m.byId.set(osric.id, osric);
  foes.forEach((id, i) => {
    const b = newUnitView(id);
    b.def = 'beetle';
    b.x = 2;
    b.y = i;
    m.units.push(b);
    m.byId.set(id, b);
  });
  const pb = new Playback(m);
  const pops: string[] = [];
  const pushes: number[] = [];
  const stings: string[] = [];
  let slowFrames = 0;
  pb.juice = {
    pop: (_kind: string, text: string) => pops.push(text),
    ribbon: () => {},
  } as unknown as Floaters;
  pb.impact.bind({
    screenDir(dx, dy, out) {
      out.x = dx - dy;
      out.y = (dx + dy) / 2;
    },
    kick: () => {},
    // Only the signature's own push-in (a double kill and the finisher have theirs).
    push: (_x, _y, ms) => {
      if (ms === SIG_PUSH_MS) pushes.push(ms);
    },
    flash: () => {},
    squash: () => {},
  });
  unbind = bindStings((name) => stings.push(name));
  // The player's turn, a fresh battle.
  pb.synced('player', true);
  pb.freshBattle();
  const run = (secs: number) => {
    for (let t = 0; t < secs; t += 1 / 60) {
      pb.impact.frame();
      pb.update(1 / 60);
      if (pb.impact.slowed) slowFrames++;
    }
  };
  return { m, pb, pops, pushes, stings, run, slow: () => slowFrames };
}

const OPEN = { battle: { result: null } } as unknown as GameState;

/** Gust blows `unit` (row y) off the east edge. */
const blownOff = (unit: string, y: number): GameEvent[] =>
  [
    { type: 'push', unit, from: { x: 2, y }, to: { x: 3, y }, dir: 'E', cause: 'gust' },
    { type: 'fall', unit, at: { x: 3, y } },
    { type: 'death', unit, at: { x: 3, y }, side: 'drowned', def: 'beetle' },
  ] as GameEvent[];

/** Rime's lance shatters frozen `unit` (row y): a kill, or a blow it lives through. */
const shatter = (unit: string, y: number, kill = true): GameEvent[] =>
  [
    {
      type: 'damage',
      unit,
      at: { x: 2, y },
      source: 'rime',
      base: 1,
      amount: 3,
      hpBefore: kill ? 3 : 5,
      hpAfter: kill ? 0 : 2,
      mods: ['shatter'],
    },
    ...(kill ? [{ type: 'death', unit, at: { x: 2, y }, side: 'drowned', def: 'beetle' }] : []),
  ] as GameEvent[];

const plain = (unit: string, y: number): GameEvent[] =>
  [
    {
      type: 'damage',
      unit,
      at: { x: 2, y },
      source: 'bolt',
      base: 1,
      amount: 1,
      hpBefore: 1,
      hpAfter: 0,
      mods: [],
    },
    { type: 'death', unit, at: { x: 2, y }, side: 'drowned', def: 'beetle' },
  ] as GameEvent[];

describe("hook28: Gust's first fall of a battle", () => {
  it('slows the board, pushes the camera in, plays its own sting and says OFF THE EDGE!', () => {
    const { pb, pops, pushes, stings, run, slow } = board();
    pb.play(blownOff('d1', 0), OPEN);
    run(2.5);
    expect(stings).toContain('sting.gale');
    expect(pushes.length).toBe(1);
    expect(slow()).toBeGreaterThan(10);
    expect(pops).toContain(JUICE_WORDS.overEdge);
    expect(pops).not.toContain(JUICE_WORDS.fell);
  });

  it('only the first: the second fall is an ordinary FELL!', () => {
    const { pb, pops, pushes, stings, run, slow } = board();
    pb.play(blownOff('d1', 0), OPEN);
    run(2.5);
    const before = slow();
    pb.play(blownOff('d2', 1), OPEN);
    run(2.5);
    expect(stings.filter((s) => s === 'sting.gale')).toHaveLength(1);
    expect(pushes.length).toBe(1);
    expect(slow()).toBe(before);
    expect(pops).toContain(JUICE_WORDS.fell);
  });

  it('a new battle arms it again', () => {
    const { pb, stings, run } = board();
    pb.play(blownOff('d1', 0), OPEN);
    run(2.5);
    pb.freshBattle();
    pb.play(blownOff('d2', 1), OPEN);
    run(2.5);
    expect(stings.filter((s) => s === 'sting.gale')).toHaveLength(2);
  });

  it("a fall on the Drowned's turn (the weather's doing) is not the player's moment", () => {
    const { pb, stings, pushes, run } = board();
    pb.synced('enemy', false);
    pb.play(blownOff('d1', 0), OPEN);
    run(2.5);
    expect(stings).not.toContain('sting.gale');
    expect(pushes).toEqual([]);
    // It is still to come.
    pb.synced('player', true);
    pb.play(blownOff('d2', 1), OPEN);
    run(2.5);
    expect(stings).toContain('sting.gale');
  });

  it('reduced motion: the words and the sound, no slow-down, no push', () => {
    const { pb, pops, pushes, stings, run, slow } = board();
    pb.reduced = true;
    pb.impact.reduced = true;
    pb.play(blownOff('d1', 0), OPEN);
    run(2.5);
    expect(pops).toContain(JUICE_WORDS.overEdge);
    expect(stings).toContain('sting.gale');
    expect(slow()).toBe(0);
    expect(pushes).toEqual([]);
  });
});

describe("hook28: Rime's first shatter of a battle", () => {
  it('a shatter kill slows the board, pushes in and plays the shatter sting, once', () => {
    const { pb, pops, pushes, stings, run, slow } = board();
    pb.play(shatter('d1', 0), OPEN);
    run(2);
    expect(stings).toContain('sting.shatter');
    expect(pushes.length).toBe(1);
    expect(slow()).toBeGreaterThan(10);
    expect(pops).toContain(JUICE_WORDS.shattered);
    const before = slow();
    pb.play(shatter('d2', 1), OPEN);
    run(2);
    expect(stings.filter((s) => s === 'sting.shatter')).toHaveLength(1);
    expect(slow()).toBe(before);
  });

  it('a shatter the Drowned lives through counts too', () => {
    const { pb, stings, pushes, run } = board();
    pb.play(shatter('d1', 0, false), OPEN);
    run(2);
    expect(stings).toContain('sting.shatter');
    expect(pushes.length).toBe(1);
  });

  it('an ordinary kill is neither moment, and the two moments are separate', () => {
    const { pb, stings, run } = board();
    pb.play(plain('d1', 0), OPEN);
    run(1.5);
    expect(stings).toEqual([]);
    pb.play(shatter('d2', 1), OPEN);
    run(2);
    pb.play(blownOff('d3', 2), OPEN);
    run(2.5);
    expect(stings.filter((s) => s.startsWith('sting.'))).toEqual(['sting.shatter', 'sting.gale']);
  });
});

describe('hook28: impact.slow', () => {
  it('lets only a part of the time through while it lasts, then all of it', () => {
    const im = new Impact();
    im.slow(200, 0.25);
    expect(im.slowed).toBe(true);
    im.frame();
    expect(im.consume(0.1)).toBeCloseTo(0.025);
    // The fx layer's clock slows with the board's.
    expect(im.held(0.1)).toBeCloseTo(0.025);
    im.frame();
    // 0.1 s of slow left, then 0.1 s at full speed.
    expect(im.consume(0.2)).toBeCloseTo(0.025 + 0.1);
    expect(im.slowed).toBe(false);
    im.frame();
    expect(im.consume(0.016)).toBeCloseTo(0.016);
  });

  it('is capped, keeps the longer of two, and is nothing under reduced motion', () => {
    const im = new Impact();
    im.slow(5000);
    im.frame();
    let wall = 0;
    while (im.slowed && wall < 5) {
      im.consume(1 / 60);
      wall += 1 / 60;
    }
    expect(wall).toBeLessThan(MAX_SLOW + 0.05);
    expect(SLOW_K).toBeGreaterThan(0);
    expect(SLOW_K).toBeLessThan(1);
    const calm = new Impact();
    calm.reduced = true;
    calm.slow(300);
    expect(calm.slowed).toBe(false);
    calm.frame();
    expect(calm.consume(0.1)).toBeCloseTo(0.1);
  });

  it('a hit-stop comes first, then the slow', () => {
    const im = new Impact();
    im.stop(50);
    im.slow(100, 0.5);
    im.frame();
    // 0.05 held, then 0.05 of slow at half speed.
    expect(im.consume(0.1)).toBeCloseTo(0.025);
  });
});
