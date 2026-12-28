// fix29b (panel23e-a FRICTION-1): after the first unlock the reward said "8/15 to unlock Dusk"
// over a meter of 9 pips with 2 lit. polish31 (panel23g-a #2): the line, the replay card and
// Records all say the stars still to earn ("7 ★ to unlock Dusk"), which the pips (pips − lit)
// and the record (need − got) agree on, at every threshold in the table (6/15/24/33/45).

import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content';
import { t } from '../../content/copy';
import { unlockTable } from '../../content/unlocks';
import { unlockMeter } from '../../game/unlocks';
import { unlockWords } from './view';

const table = unlockTable(loadContent().upgrades);
const steps = table.unlocks.map((u) => u.stars);

/** The "n" of "n ★ to unlock …". */
const toGo = (line: string) => {
  const m = /(\d+)\s*★/.exec(line);
  if (!m) throw new Error(`no count in "${line}"`);
  return Number(m[1]);
};

describe('polish31: the unlock line says the stars still to earn', () => {
  it('the thresholds are the table as it stands', () => {
    expect(steps).toEqual([6, 15, 24, 33, 45]);
  });

  it('at every star count below the last threshold, the pips and the total agree', () => {
    for (let stars = 0; stars < steps.at(-1)!; stars++) {
      const m = unlockMeter(table, stars, 1)!;
      const line = unlockWords({ got: m.got, need: m.need, name: 'X', pips: m.pips, lit: m.lit });
      expect({ stars, n: toGo(line) }).toEqual({ stars, n: m.pips - m.lit });
      expect(toGo(line)).toBe(m.need - m.got);
      expect(line).toBe(t('flow.reward.unlockNext', { n: m.need - m.got, name: 'X' }));
      expect(line).not.toMatch(/\d\s*\//);
    }
  });

  it('the panel case: 8 stars after Hoarfrost reads 7 to go, as the 9 pips with 2 lit', () => {
    const m = unlockMeter(table, 8, 3)!;
    expect(m).toMatchObject({ pips: 9, lit: 2 });
    expect(unlockWords({ ...m, name: 'Dusk' })).toBe(
      t('flow.reward.unlockNext', { n: 7, name: 'Dusk' }),
    );
  });

  it('with no meter the line says the same', () => {
    expect(toGo(unlockWords({ got: 8, need: 15, name: 'Dusk' }))).toBe(7);
    expect(toGo(unlockWords({ got: 8, need: 99, name: 'X', pips: 91, lit: 2 }))).toBe(91);
  });

  it('a fresh stretch reads the same way, never "0/n"', () => {
    const m = unlockMeter(table, 6, 0)!;
    expect(m.lit).toBe(0);
    expect(unlockWords({ ...m, name: 'Dusk' })).toBe(
      t('flow.reward.unlockNext', { n: m.pips, name: 'Dusk' }),
    );
  });
});
