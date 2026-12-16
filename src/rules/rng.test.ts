import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  cloneRng,
  createRng,
  dailySeed,
  fork,
  hashString,
  nextFloat,
  nextInt,
  nextU32,
  pick,
  pickWeighted,
  shuffle,
} from './rng';

const draw = (st: ReturnType<typeof createRng>, n: number): number[] =>
  Array.from({ length: n }, () => nextU32(st));

describe('rng', () => {
  afterEach(() => vi.restoreAllMocks());

  test('golden stream is frozen (saves and the Daily Squall depend on it)', () => {
    expect(hashString('squallwright')).toBe(1700171354);
    expect(hashString('')).toBe(2166136261);
    expect(draw(createRng('squallwright'), 4)).toEqual([
      4215207775, 3165836679, 3558567237, 4114035991,
    ]);
    expect(draw(createRng(42), 2)).toEqual([1028872839, 2516511472]);
    expect(draw(fork(createRng('p'), 'ai'), 2)).toEqual([2172055058, 2787770671]);
  });

  test('same seed gives the same sequence; different seeds differ', () => {
    expect(draw(createRng('a'), 50)).toEqual(draw(createRng('a'), 50));
    expect(draw(createRng(7), 50)).toEqual(draw(createRng(7), 50));
    expect(draw(createRng('a'), 50)).not.toEqual(draw(createRng('b'), 50));
    expect(draw(createRng(1), 50)).not.toEqual(draw(createRng(2), 50));
  });

  test('state survives JSON and structuredClone and continues identically', () => {
    const st = createRng('save');
    draw(st, 17);
    const viaJson = JSON.parse(JSON.stringify(st));
    const viaClone = structuredClone(st);
    const viaCopy = cloneRng(st);
    const expected = draw(st, 30);
    expect(draw(viaJson, 30)).toEqual(expected);
    expect(draw(viaClone, 30)).toEqual(expected);
    expect(draw(viaCopy, 30)).toEqual(expected);
  });

  test('fork is deterministic, label-dependent and does not advance the parent', () => {
    const parent = createRng('battle');
    const before = cloneRng(parent);
    const ai1 = fork(parent, 'ai');
    const ai2 = fork(parent, 'ai');
    const weather = fork(parent, 'weather');
    expect(parent).toEqual(before);
    expect(draw(ai1, 20)).toEqual(draw(ai2, 20));
    expect(draw(fork(parent, 'ai'), 20)).not.toEqual(draw(weather, 20));
    // child streams are not the parent stream
    expect(draw(fork(parent, 'ai'), 20)).not.toEqual(draw(cloneRng(parent), 20));
    // drawing from a child never touches the parent
    draw(ai1, 100);
    expect(parent).toEqual(before);
  });

  test('ranges and helpers', () => {
    const st = createRng('ranges');
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60000; i++) {
      const v = nextInt(st, 0, 5);
      expect(Number.isInteger(v)).toBe(true);
      counts[v] = (counts[v] ?? 0) + 1;
    }
    for (const c of counts) expect(c).toBeGreaterThan(9000);
    for (let i = 0; i < 1000; i++) {
      const f = nextFloat(st);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const u = nextU32(st);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(0xffffffff);
    }
    expect(nextInt(st, 3, 3)).toBe(3);
    expect(() => nextInt(st, 4, 3)).toThrow(RangeError);
    expect(['x', 'y', 'z']).toContain(pick(st, ['x', 'y', 'z']));
    expect(() => pick(st, [])).toThrow(RangeError);
    expect(
      pickWeighted(st, [
        { item: 'only', weight: 0 },
        { item: 'w', weight: 1 },
      ]),
    ).toBe('w');
    const arr = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const shuffled = shuffle(createRng('sh'), [...arr]);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(arr);
    expect(shuffle(createRng('sh'), [...arr])).toEqual(shuffled);
  });

  test('never calls Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    const st = createRng('no-math-random');
    draw(st, 100);
    fork(st, 'x');
    shuffle(st, [1, 2, 3, 4]);
    pickWeighted(st, [{ item: 1, weight: 2 }]);
    expect(spy).not.toHaveBeenCalled();
    const src = readFileSync(fileURLToPath(new URL('./rng.ts', import.meta.url)), 'utf8');
    expect(src.includes('Math.random(')).toBe(false);
    expect(/\bimport\b/.test(src)).toBe(false);
  });

  test('daily seed is derived from the UTC date only (D-006)', () => {
    expect(dailySeed('2026-12-15')).toBe('squallwright-daily:v1:2026-12-15');
    expect(() => dailySeed('15/12/2026')).toThrow(RangeError);
    expect(draw(createRng(dailySeed('2026-12-15')), 5)).toEqual(
      draw(createRng(dailySeed('2026-12-15')), 5),
    );
  });
});
