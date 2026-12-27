// intro10 (critic9 P2): the weather chip's band fits, the end-turn count says hits, the region's
// weather line never says "Mostly" over a shuffled deck.
import { describe, expect, it } from 'vitest';
import { t } from '../content/copy';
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
    expect(chipBand(card('rain'))).toBe(t('hud.chip.on', { sign: t('words.sign.rain') }));
    expect(chipBand(card('gust'))).toBe(t('hud.chip.on', { sign: t('words.sign.gust') }));
    expect(chipBand(card('frost'))).toBe(CHIP_FROST);
    expect(chipBand(card('frost', true))).toBe(t('hud.chip.wide'));
    // literal: a length budget for the English copy (360 px); a translation is checked on device.
    for (const k of ['rain', 'gust', 'frost'] as const) {
      expect(chipBand(card(k)).length).toBeLessThanOrEqual(11);
      expect(chipBand(card(k, true)).length).toBeLessThanOrEqual(11);
    }
  });

  it('house hits count hits, as the diamonds do', () => {
    expect(houseHits(1)).toBe(t('readout.houseHits', { n: 1 }));
    expect(houseHits(2)).toBe(t('readout.houseHits', { n: 2 }));
  });

  it('the region weather line reads the deck honestly', () => {
    const k = (name: string, count: number) => ({ name, count });
    const or = t('flow.weather.or');
    const and = t('flow.weather.and');
    expect(weatherLine([k('Rain', 2), k('Wind', 2), k('Frost', 4)])).toBe(
      t('flow.weather.mostOften', { top: 'Frost', rest: `Rain ${or} Wind` }),
    );
    expect(weatherLine([k('Rain', 3), k('Wind', 3), k('Frost', 2), k('Squall', 1)])).toBe(
      t('flow.weather.mostOften', { top: `Rain ${and} Wind`, rest: `Frost ${or} Squall` }),
    );
    expect(weatherLine([k('Rain', 6)])).toBe(t('flow.weather.every', { name: 'Rain' }));
    expect(weatherLine([])).toBe('');
  });
});
