import { describe, expect, it } from 'vitest';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { AlmanacCard, Unit } from '../rules/types';
import { battleOf } from './testing';
import {
  ABILITY_NAME,
  bandLabel,
  drownedNote,
  intentWords,
  ordinal,
  resultWords,
  stepBanner,
  turnLabel,
  UPGRADE_NAME,
  unitName,
  unitShort,
  WEATHER_NAME,
  WRIGHT_ABILITIES,
  WRIGHT_NAME,
  WRIGHT_ROLE,
  weatherEffect,
  weatherTip,
} from './words';

const card = (c: Partial<AlmanacCard>): AlmanacCard =>
  ({
    kind: 'rain',
    axis: 'row',
    bands: [3],
    dir: null,
    marks: [],
    hide: 0,
    wide: false,
    ...c,
  }) as AlmanacCard;

describe('words from content', () => {
  it('names wrights, abilities and upgrades from the content pack', () => {
    expect(WRIGHT_NAME).toEqual({ wren: 'Wren', osric: 'Osric', hesper: 'Hesper' });
    expect(WRIGHT_ROLE.osric).toBe('Galewright');
    expect(WRIGHT_ABILITIES.osric).toEqual(['gust', 'draft']);
    expect(ABILITY_NAME.bolt).toBe('Bolt');
    expect(UPGRADE_NAME.headwind).toBe('Headwind');
    expect(WEATHER_NAME.squall).toBe('Squall');
  });

  it('names Drowned and gives their tip', () => {
    expect(unitName('beetle')).toBe('Brine beetle');
    expect(unitShort('beetle')).toBe('beetle');
    expect(unitShort('maelstrom')).toBe('the maelstrom');
    expect(drownedNote('shellback')).toMatch(/Freeze it/);
    expect(weatherTip('rain')).toBe('Bolt a soaked crowd.');
  });
});

describe('the Almanac in words', () => {
  it('labels bands 1-based', () => {
    expect(bandLabel(card({ bands: [3] }))).toBe('Row 4');
    expect(bandLabel(card({ axis: 'col', bands: [1] }))).toBe('Column 2');
    expect(
      bandLabel(card({ kind: 'squall', axis: null, bands: [], marks: [{ x: 1, y: 1 }] })),
    ).toBe('1 marked tiles');
  });

  it('says what a gust does and which way', () => {
    expect(weatherEffect(card({ kind: 'gust', dir: 'E' }))).toBe(
      'Every unbraced unit in that row slides one tile east.',
    );
  });
});

describe('turn words', () => {
  it('banners every step but the round end', () => {
    expect(stepBanner('player')?.title).toBe('Your move');
    expect(stepBanner('roundEnd')).toBeNull();
  });
  it('labels turns and ordinals', () => {
    expect(turnLabel({ turn: 2, turnLimit: 5 })).toBe('Turn 2 / 5');
    expect(turnLabel({ turn: 2, turnLimit: 0 })).toBe('Turn 2');
    expect([1, 2, 3, 4, 11, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '22nd']);
  });
  it('words the result', () => {
    expect(resultWords('lost', 'glassEmpty').title).toBe('The glass is empty');
    expect(resultWords('won', 'survived').title).toBe('The valley holds');
  });
});

describe('intents name what they land on', () => {
  for (const s of SITUATIONS) {
    it(`situation ${s.id}: every Drowned intent reads as a sentence`, () => {
      const b = battleOf(s);
      for (const u of b.units.filter((x: Unit) => x.side === 'drowned')) {
        const w = intentWords(b, u, u.intent);
        expect(w).toMatch(/[.]$/);
        expect(w).not.toMatch(/undefined|NaN/);
      }
    });
  }

  it('a frozen Drowned skips', () => {
    const b = battleOf(SITUATIONS[0] as (typeof SITUATIONS)[number]);
    const u = b.units.find((x) => x.side === 'drowned') as Unit;
    u.frozen = true;
    expect(intentWords(b, u, u.intent)).toBe('Frozen: it skips its attack.');
  });
});
