// fix29b (panel23e-a FRICTION-1): after the first unlock the reward said "8/15 to unlock Dusk"
// over a meter of 9 pips with 2 lit. The line and the pips now count the same stars, at every
// threshold in the table (6/15/24/33/45).

import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { unlockTable } from '../../content/unlocks';
import { unlockMeter } from '../../game/unlocks';
import { unlockWords } from './view';

const table = unlockTable(loadContent().upgrades);
const steps = table.unlocks.map((u) => u.stars);

/**
 * The "a/b" in the line. fix30a (panel23f-b: "★ 0/9 para desbloquear…" read oddly): a fresh
 * stretch (nothing lit) says "Next unlock: X, 9 ★ away", which counts as 0 of 9.
 */
const counts = (line: string) => {
  const m = /(\d+)\s*\/\s*(\d+)/.exec(line);
  if (m) return { a: Number(m[1]), b: Number(m[2]) };
  const fresh = /(\d+)\s*★/.exec(line);
  if (fresh) return { a: 0, b: Number(fresh[1]) };
  throw new Error(`no a/b in "${line}"`);
};

describe('fix29b: the unlock line counts what its pips count', () => {
  it('the thresholds are the table as it stands', () => {
    expect(steps).toEqual([6, 15, 24, 33, 45]);
  });

  it('at every star count below the last threshold, the line reads lit/pips', () => {
    for (let stars = 0; stars < steps.at(-1)!; stars++) {
      const m = unlockMeter(table, stars, 1)!;
      const line = unlockWords({ got: m.got, need: m.need, name: 'X', pips: m.pips, lit: m.lit });
      const { a, b } = counts(line);
      expect({ stars, a, b }).toEqual({ stars, a: m.lit, b: m.pips });
      // Still says how far there is to go, the same as the total would.
      expect(b - a).toBe(m.need - m.got);
    }
  });

  it('at each threshold the meter starts over at 0 of the next stretch', () => {
    const from = [0, ...steps.slice(0, -1)];
    steps.forEach((need, i) => {
      const at = from[i]!;
      const m = unlockMeter(table, at, 0)!;
      expect(m.need).toBe(need);
      const line = unlockWords({ got: m.got, need: m.need, name: 'X', pips: m.pips, lit: m.lit });
      expect(counts(line)).toEqual({ a: 0, b: need - at });
      // One short of the next: every pip but one lit, and the line says so.
      const near = unlockMeter(table, need - 1, 0)!;
      const l2 = unlockWords({
        got: near.got,
        need: near.need,
        name: 'X',
        pips: near.pips,
        lit: near.lit,
      });
      expect(counts(l2)).toEqual({ a: need - at - 1, b: need - at });
    });
  });

  it('the panel case: 8 stars after Hoarfrost reads 2/9, as the pips', () => {
    const m = unlockMeter(table, 8, 3)!;
    expect(m).toMatchObject({ pips: 9, lit: 2 });
    expect(counts(unlockWords({ ...m, name: 'Dusk' }))).toEqual({ a: 2, b: 9 });
  });

  it('with no meter the line keeps the record total', () => {
    expect(counts(unlockWords({ got: 8, need: 15, name: 'Dusk' }))).toEqual({ a: 8, b: 15 });
    expect(counts(unlockWords({ got: 8, need: 99, name: 'X', pips: 91, lit: 2 }))).toEqual({
      a: 8,
      b: 99,
    });
  });

  it('fix30a: a fresh stretch reads as the next unlock and its distance, not 0/n', () => {
    const m = unlockMeter(table, 6, 0)!;
    expect(m.lit).toBe(0);
    const line = unlockWords({ ...m, name: 'Dusk' });
    expect(line).toBe(t('flow.reward.unlockFresh', { need: m.pips, name: 'Dusk' }));
    expect(line).not.toMatch(/\b0\s*\//);
  });
});
