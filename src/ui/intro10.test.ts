// intro10 (critic9 P2): the weather chip's band fits, the end-turn count says hits, the region's
// weather line never says "Mostly" over a shuffled deck.
import { describe, expect, it } from 'vitest';
import type { AlmanacCard } from '../rules/types';
import { weatherLine } from '../scenes/run/flow';
import { CHIP_FROST, chipBand } from './hud';
import { houseHits } from './readout';

const card = (kind: AlmanacCard['kind'], wide = false): AlmanacCard => ({
  kind,
  wide,
  axis: 'row',
  bands: wide ? [2, 3] : [2],
  dir: kind === 'gust' ? 'E' : null,
  marks: [],
  hide: 0,
});

describe('intro10 copy', () => {
  it('the chip band is short enough for 360 px', () => {
    expect(chipBand(card('rain'))).toBe('On puddles');
    expect(chipBand(card('gust'))).toBe('On arrows');
    expect(chipBand(card('frost'))).toBe(CHIP_FROST);
    expect(chipBand(card('frost', true))).toBe('Wide band');
    for (const k of ['rain', 'gust', 'frost'] as const) {
      expect(chipBand(card(k)).length).toBeLessThanOrEqual(11);
      expect(chipBand(card(k, true)).length).toBeLessThanOrEqual(11);
    }
  });

  it('house hits count hits, as the diamonds do', () => {
    expect(houseHits(1)).toBe('1 house hit');
    expect(houseHits(2)).toBe('2 house hits');
  });

  it('the region weather line reads the deck honestly', () => {
    const k = (name: string, count: number) => ({ name, count });
    expect(weatherLine([k('Rain', 2), k('Wind', 2), k('Frost', 4)])).toBe(
      'Frost most often, sometimes Rain or Wind.',
    );
    expect(weatherLine([k('Rain', 3), k('Wind', 3), k('Frost', 2), k('Squall', 1)])).toBe(
      'Rain and Wind most often, sometimes Frost or Squall.',
    );
    expect(weatherLine([k('Rain', 6)])).toBe('Rain every turn.');
    expect(weatherLine([])).toBe('');
  });
});
