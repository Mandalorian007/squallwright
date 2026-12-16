import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { SITUATIONS, type Situation } from '../rules/situations/fixtures';
import type { AlmanacCard, Unit } from '../rules/types';
import { battleOf } from './testing';

// The Anchor's health is content (balance2 tunes it): read it, and the health it is wounded at.
const anchorHp = loadContent().units.anchor?.hp as number;
const anchorWounded = Math.floor(anchorHp / 2);

import {
  ABILITY_NAME,
  bandLabel,
  coldNote,
  drownedNote,
  END_ARIA,
  healthWords,
  intentWords,
  isBossDef,
  ordinal,
  resultWords,
  stepBanner,
  tagWords,
  turnLabel,
  UPGRADE_NAME,
  unitName,
  unitShort,
  unitTags,
  WEATHER_NAME,
  WRIGHT_ABILITIES,
  WRIGHT_NAME,
  WRIGHT_ROLE,
  weatherEffect,
  weatherTip,
  woundedWords,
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
    expect(bandLabel(card({ bands: [3] }))).toBe('The striped line');
    expect(bandLabel(card({ axis: 'col', bands: [1] }))).toBe('The striped line');
    expect(
      bandLabel(card({ kind: 'squall', axis: null, bands: [], marks: [{ x: 1, y: 1 }] })),
    ).toBe('1 marked tiles');
  });

  it('says what a gust does and which way', () => {
    expect(weatherEffect(card({ kind: 'gust', dir: 'E' }))).toBe(
      'Every unbraced unit in the striped line slides one tile down-right.',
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

describe('boss words', () => {
  // A plain 8×8 field with water at the top left and a house at (7,3).
  const board = (units: Situation['units'], rows?: string[]) =>
    battleOf({
      ...SITUATIONS[0]!,
      map: {
        ...SITUATIONS[0]!.map,
        rows: rows ?? [
          'wwwwgggg',
          'gggggggg',
          'gggggggg',
          'gggggggh',
          'gggggggg',
          'gggggggg',
          'gggggggg',
          'gggggggg',
        ],
      },
      units,
    } as Situation);

  it('the Anchor’s chain says what it catches and where it ends up', () => {
    const intent = { kind: 'line', dir: 'E', length: 4, damage: 0, dig: false, drag: 2 } as const;
    const empty = board([{ id: 'a', def: 'anchor', x: 0, y: 4, intent }]);
    const a = empty.units[0]!;
    expect(intentWords(empty, a, a.intent)).toBe('Chain down-right: catches nothing.');
    const b = board([
      { id: 'a', def: 'anchor', x: 0, y: 4, intent },
      { id: 'w', def: 'wren', x: 4, y: 4 },
    ]);
    const words = intentWords(b, b.units[0]!, intent);
    expect(words).toMatch(/^Chain down-right: drags Wren 2 tiles/);
  });

  it('a chain thrown both ways reads each end, in the order the rules resolve them', () => {
    const intent = {
      kind: 'line',
      dir: 'E',
      length: 4,
      damage: 1,
      dig: false,
      drag: 2,
      both: true,
    } as const;
    const b = board([
      { id: 'a', def: 'anchor', x: 3, y: 4, intent },
      { id: 'w', def: 'wren', x: 7, y: 4 },
    ]);
    const words = intentWords(b, b.units[0]!, intent);
    expect(words).toMatch(
      /^Chain down-right: drags Wren 2 tiles.*Wren takes 1\. Chain up-left: catches nothing\.$/,
    );
    expect(coldNote('anchor')).toBe('It can’t be frozen.');
    expect(coldNote('dredger')).toBeNull();
  });

  it('the Dredger’s dig names the tiles it turns to water and who it hits', () => {
    const intent = { kind: 'line', dir: 'S', length: 4, damage: 1, dig: true } as const;
    const b = board([
      { id: 'd', def: 'dredger', x: 2, y: 2, intent },
      { id: 'w', def: 'wren', x: 2, y: 4 },
    ]);
    expect(intentWords(b, b.units[0]!, intent)).toBe(
      'Digs the 4 tiles down-left of it into water, 1 to each: Wren takes 1.',
    );
    const lone = board([{ id: 'd', def: 'dredger', x: 2, y: 2, intent }]);
    expect(intentWords(lone, lone.units[0]!, intent)).toMatch(/Nothing in its way\.$/);
  });

  it('the Choir’s frost names the ice and who freezes', () => {
    const intent = { kind: 'flood', x: 0, y: 0, frost: true } as const;
    const b = board([
      { id: 's', def: 'singer', x: 5, y: 5, intent },
      { id: 'w', def: 'wren', x: 1, y: 0 },
    ]);
    expect(intentWords(b, b.units[0]!, intent)).toMatch(
      /^Frost on a 2×2 patch: .*Wren freezes, and stays frozen through your next turn\.$/,
    );
    const both = board([
      { id: 's', def: 'singer', x: 5, y: 5, intent },
      { id: 'w', def: 'wren', x: 1, y: 0 },
      { id: 'k', def: 'beetle', x: 0, y: 0, intent: null },
    ]);
    expect(intentWords(both, both.units[0]!, intent)).toMatch(
      /The beetle and Wren freeze\. Wren stays frozen through your next turn\.$/,
    );
    const dry = board([{ id: 's', def: 'singer', x: 5, y: 5, intent: { ...intent, x: 4, y: 4 } }]);
    expect(intentWords(dry, dry.units[0]!, dry.units[0]!.intent)).toBe(
      'Frost on a 2×2 patch. No open water there to freeze.',
    );
  });

  it('words never change the battle they read', () => {
    const intent = { kind: 'line', dir: 'S', length: 4, damage: 1, dig: true } as const;
    const b = board([
      { id: 'd', def: 'dredger', x: 2, y: 2, intent },
      { id: 'w', def: 'wren', x: 2, y: 4 },
    ]);
    const before = JSON.stringify(b);
    intentWords(b, b.units[0]!, intent);
    expect(JSON.stringify(b)).toBe(before);
  });

  it('tags: conducts, chain, frost, never moves, and wounded where it matters', () => {
    const b = board([
      { id: 'd', def: 'dredger', x: 2, y: 2 },
      { id: 'a', def: 'anchor', x: 4, y: 4 },
      { id: 's', def: 'singer', x: 0, y: 6 },
    ]);
    const [d, a, s] = b.units as [Unit, Unit, Unit];
    expect(unitTags(d)).toEqual(['conducts']);
    expect(unitTags(a)).toEqual(['chain', 'still']);
    expect(unitTags(s)).toEqual(['conducts', 'frost', 'still']);
    a.hp = anchorWounded;
    expect(unitTags(a)).toEqual(['wounded', 'chain', 'still']);
    s.hp = 1;
    expect(unitTags(s)).not.toContain('wounded');
    for (const t of ['conducts', 'chain', 'frost', 'still', 'wounded'] as const) {
      expect(tagWords(t).label.length).toBeLessThanOrEqual(18);
    }
  });

  it('health reads the wounded line for the bosses it changes', () => {
    const b = board([
      { id: 'a', def: 'anchor', x: 4, y: 4 },
      { id: 's', def: 'singer', x: 0, y: 6 },
    ]);
    const [a, s] = b.units as [Unit, Unit];
    expect(healthWords(a).text).toBe(
      `${anchorHp} / ${anchorHp} health · wounded at ${anchorWounded}`,
    );
    a.hp = anchorWounded;
    expect(healthWords(a)).toMatchObject({
      wounded: true,
      text: `${anchorWounded} / ${anchorHp} health · wounded`,
    });
    expect(healthWords(s)).toMatchObject({ woundedAt: null, text: '8 / 8 health' });
    expect(woundedWords('anchor')).toMatch(/drags 1 tile further/);
    expect(woundedWords('singer')).toBeNull();
    expect(isBossDef('anchor')).toBe(true);
    expect(isBossDef('wren')).toBe(false);
  });

  it('End turn has spoken names for Skip and Confirm', () => {
    expect(END_ARIA.skip.length).toBeGreaterThan(0);
    expect(END_ARIA.confirm.length).toBeGreaterThan(0);
  });
});
