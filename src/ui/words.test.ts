import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t, tx } from '../content/copy';
import { HEROES } from '../content/registry';
import { copyStart, escapeRe } from '../content/testing';
import { createRules } from '../rules';
import { SITUATIONS, type Situation } from '../rules/situations/fixtures';
import type { AlmanacCard, BattleState, GameState, Unit } from '../rules/types';
import type { ReachCode } from '../scenes/battle-model';
import { battleOf } from './testing';

// The Anchor's health is content (balance2 tunes it): read it, and the health it is wounded at.
const anchorHp = loadContent().units.anchor?.hp as number;
const anchorWounded = Math.floor(anchorHp / 2);
const singerHp = loadContent().units.singer?.hp as number;
const WREN = HEROES.wren.name;
const OSRIC = HEROES.osric.name;
const HESPER = HEROES.hesper.name;
/** A direction as the words put it after "slides 1 tile" (a leading space). */
const dirE = ` ${t('words.dir.E')}`;
const chainLead = (d: 'E' | 'W') =>
  t('words.chain.lead', { dir: t(d === 'E' ? 'words.dir.E' : 'words.dir.W') });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

import {
  ABILITY_NAME,
  almanacBand,
  armorWords,
  bandLabel,
  bossFallWords,
  coldNote,
  drownedNote,
  END_ARIA,
  gustNow,
  healthWords,
  heroHealth,
  heroHealthLine,
  intentWords,
  isBossDef,
  LOST_TITLE,
  lossCause,
  nearMiss,
  nextCardLine,
  ordinal,
  phaseWords,
  RETRY_LABEL,
  refusalLine,
  regionBossKey,
  resultPanel,
  resultWords,
  riseWords,
  starWords,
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
  weatherMoves,
  weatherShort,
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
    expect(WRIGHT_NAME).toEqual(
      Object.fromEntries(Object.entries(HEROES).map(([id, h]) => [id, h.name])),
    );
    expect(WRIGHT_ROLE.osric).toBe(t('units.osric.title'));
    expect(WRIGHT_ABILITIES.osric).toEqual(['gust']);
    expect(ABILITY_NAME.bolt).toBe('Bolt');
    expect(UPGRADE_NAME.headwind).toBe('Headwind');
    expect(WEATHER_NAME.squall).toBe(t('weather.squall.name'));
  });

  it('names Drowned and gives their tip', () => {
    expect(unitName('beetle')).toBe('Brine beetle');
    expect(unitShort('beetle')).toBe('beetle');
    expect(unitShort('maelstrom')).toBe('the maelstrom');
    expect(drownedNote('shellback')).toContain(t('units.shellback.tip'));
    expect(weatherTip('rain')).toBe(t('weather.rain.tip'));
  });
});

describe('the Almanac in words', () => {
  it('labels bands 1-based', () => {
    // intro9: the words name the mark the board draws (ripples, arrows, snowflakes), no stripes.
    const on = (sign: 'rain' | 'gust' | 'frost') =>
      t('words.band.onTiles', { sign: t(`words.sign.${sign}`) });
    expect(bandLabel(card({ kind: 'rain', bands: [3] }))).toBe(on('rain'));
    expect(bandLabel(card({ kind: 'gust', axis: 'col', bands: [1, 4] }))).toBe(on('gust'));
    expect(bandLabel(card({ kind: 'frost', bands: [2] }))).toBe(on('frost'));
    expect(
      bandLabel(card({ kind: 'squall', axis: null, bands: [], marks: [{ x: 1, y: 1 }] })),
    ).toBe(t('words.band.markedTiles', { n: 1 }));
  });

  it('every card variant reads as plain words, wide and empty ones included (polish11)', () => {
    const kinds = ['rain', 'gust', 'frost', 'squall', 'fog', 'calm'] as const;
    const mark = { x: 1, y: 1 };
    const seen: string[] = [];
    for (const kind of kinds)
      for (const wide of [false, true])
        for (const bands of [[], [3], [3, 4]])
          for (const n of [0, 1, 2, 3, 6]) {
            const c = card({
              kind,
              wide,
              axis: bands.length > 0 && kind !== 'squall' && kind !== 'fog' ? 'row' : null,
              bands: kind === 'squall' || kind === 'fog' || kind === 'calm' ? [] : bands,
              dir: kind === 'gust' ? 'E' : null,
              marks: kind === 'squall' ? Array.from({ length: n }, () => mark) : [],
              hide: kind === 'fog' ? n : 0,
            });
            seen.push(
              bandLabel(c),
              almanacBand(c),
              weatherEffect(c),
              weatherShort(c),
              weatherEffect(c, battleOf(SITUATIONS[0]!), []),
            );
          }
    for (const t of seen) {
      expect(t, t).not.toMatch(/undefined|null|NaN|\$\{/);
      // No empty template: a count of 0, a stray comma or space, "nothing … wide".
      expect(t, t).not.toMatch(/\b0 |^,|, *$|,,| ,| {2}|^\s|\s$/);
      expect(t, t).not.toMatch(/(nothing|no) [^.]*, wide/i);
      expect(t, t).not.toMatch(/\b1 \w+s\b/);
      expect(t.length, t).toBeGreaterThan(0);
    }
    expect(almanacBand(card({ kind: 'fog', axis: null, bands: [], hide: 0, wide: true }))).toBe(
      t('words.band.nothingToHide'),
    );
    expect(almanacBand(card({ wide: true, bands: [3, 4] }))).toBe(
      t('words.band.wide', {
        label: t('words.band.onTiles', { sign: t('words.sign.rain') }),
      }),
    );
  });

  it('says what a gust does and which way', () => {
    expect(weatherEffect(card({ kind: 'gust', dir: 'E' }))).toBe(
      t('words.effect.gust', { dir: dirE }),
    );
  });
});

describe('turn words', () => {
  it('banners every step but the round end', () => {
    expect(stepBanner('player')?.title).toBe(t('words.banner.player.title'));
    expect(stepBanner('roundEnd')).toBeNull();
  });
  it('labels turns and ordinals', () => {
    expect(turnLabel({ turn: 2, turnLimit: 5 })).toBe(
      t('words.turn.limited', { turn: 2, limit: 5 }),
    );
    expect(turnLabel({ turn: 2, turnLimit: 0 })).toBe(t('words.turn.plain', { turn: 2 }));
    // refine3 #10: a boss battle names itself on the same line.
    expect(turnLabel({ turn: 3, turnLimit: 0, kind: 'boss' })).toBe(
      t('words.turn.boss', { turn: 3, boss: t('words.bossTurn') }),
    );
    expect([1, 2, 3, 4, 11, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '22nd']);
  });
  it('words the result', () => {
    expect(resultWords('lost', 'glassEmpty').title).toBe(t('words.result.near'));
    expect(resultWords('won', 'survived').title).toBe(t('words.result.held.title'));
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
    expect(intentWords(b, u, u.intent)).toBe(t('words.intent.frozen'));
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
    expect(intentWords(empty, a, a.intent)).toBe(
      t('words.chain.nothing', { lead: chainLead('E') }),
    );
    const b = board([
      { id: 'a', def: 'anchor', x: 0, y: 4, intent },
      { id: 'w', def: 'wren', x: 4, y: 4 },
    ]);
    const words = intentWords(b, b.units[0]!, intent);
    expect(
      words.startsWith(t('words.chain.drags', { lead: chainLead('E'), name: WREN, n: 2 })),
    ).toBe(true);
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
    const drags = escapeRe(t('words.chain.drags', { lead: chainLead('E'), name: WREN, n: 2 }));
    const takes = escapeRe(t('words.hit.takes', { name: WREN, n: 1 }));
    const nothing = escapeRe(t('words.chain.nothing', { lead: chainLead('W') }));
    expect(words).toMatch(new RegExp(`^${drags}.*${takes}\\. ${nothing}$`));
    expect(coldNote('anchor')).toBeNull();
    expect(coldNote('engine')).toBe(t('words.coldNote'));
    expect(coldNote('dredger')).toBeNull();
  });

  it('the Dredger’s dig names the tiles it turns to water and who it hits', () => {
    const intent = { kind: 'line', dir: 'S', length: 4, damage: 1, dig: true } as const;
    const b = board([
      { id: 'd', def: 'dredger', x: 2, y: 2, intent },
      { id: 'w', def: 'wren', x: 2, y: 4 },
    ]);
    const lead = t('words.intent.dig', { n: 4 });
    expect(intentWords(b, b.units[0]!, intent)).toBe(
      t('words.intent.digHit', {
        lead,
        each: t('words.intent.digEach', { damage: 1 }),
        hit: t('words.hit.takes', { name: WREN, n: 1 }),
      }),
    );
    const lone = board([{ id: 'd', def: 'dredger', x: 2, y: 2, intent }]);
    expect(intentWords(lone, lone.units[0]!, intent)).toBe(t('words.intent.digNone', { lead }));
  });

  it('the Choir’s frost names the ice and who freezes', () => {
    const intent = { kind: 'flood', x: 0, y: 0, frost: true } as const;
    const b = board([
      { id: 's', def: 'singer', x: 5, y: 5, intent },
      { id: 'w', def: 'wren', x: 1, y: 0 },
    ]);
    const one = intentWords(b, b.units[0]!, intent);
    expect(one).toMatch(copyStart('words.frost.lead'));
    const froze1 = t('words.frost.froze', { lead: '', names: WREN, n: 1 });
    expect(
      one.endsWith(
        t('words.frost.allHeld', { froze: froze1, stays: t('words.frost.stays', { n: 1 }) }),
      ),
    ).toBe(true);
    const both = board([
      { id: 's', def: 'singer', x: 5, y: 5, intent },
      { id: 'w', def: 'wren', x: 1, y: 0 },
      { id: 'k', def: 'beetle', x: 0, y: 0, intent: null },
    ]);
    const names = t('words.list.and', {
      list: cap(t('words.who.the', { name: unitShort('beetle') })),
      last: WREN,
    });
    const froze2 = t('words.frost.froze', { lead: '', names, n: 2 });
    expect(
      intentWords(both, both.units[0]!, intent).endsWith(
        t('words.frost.someHeld', {
          froze: froze2,
          held: WREN,
          stays: t('words.frost.stays', { n: 1 }),
        }),
      ),
    ).toBe(true);
    const dry = board([{ id: 's', def: 'singer', x: 5, y: 5, intent: { ...intent, x: 4, y: 4 } }]);
    expect(intentWords(dry, dry.units[0]!, dry.units[0]!.intent)).toBe(t('words.frost.none'));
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

  it('armor is said on the card, and that ice cracks it (truth15, depth18)', () => {
    expect(armorWords('shellback')).toBe(t('words.armor', { n: 2 }));
    expect(armorWords('beetle')).toBeNull();
  });

  it('tags: conducts, chain, frost, never moves; no wounded tag (D-032)', () => {
    const b = board([
      { id: 'd', def: 'dredger', x: 2, y: 2 },
      { id: 'a', def: 'anchor', x: 4, y: 4 },
      { id: 's', def: 'singer', x: 0, y: 6 },
    ]);
    const [d, a, s] = b.units as [Unit, Unit, Unit];
    expect(unitTags(d)).toEqual(['conducts']);
    expect(unitTags(a)).toEqual(['chain', 'still']);
    expect(unitTags(s)).toEqual(['conducts', 'frost', 'still']);
    // D-032: a boss no longer grows when wounded, so no wounded chip.
    a.hp = anchorWounded;
    expect(unitTags(a)).toEqual(['chain', 'still']);
    for (const t of ['conducts', 'chain', 'frost', 'still'] as const) {
      expect(tagWords(t).label.length).toBeLessThanOrEqual(18);
    }
  });

  it('health is plain health: no wounded line now a boss never grows (D-032)', () => {
    const b = board([
      { id: 'a', def: 'anchor', x: 4, y: 4 },
      { id: 's', def: 'singer', x: 0, y: 6 },
    ]);
    const [a, s] = b.units as [Unit, Unit];
    expect(healthWords(a).text).toBe(t('words.health', { hp: anchorHp, max: anchorHp }));
    a.hp = anchorWounded;
    expect(healthWords(a)).toMatchObject({
      wounded: false,
      woundedAt: null,
      text: t('words.health', { hp: anchorWounded, max: anchorHp }),
    });
    expect(healthWords(s)).toMatchObject({
      woundedAt: null,
      text: t('words.health', { hp: singerHp, max: singerHp }),
    });
    expect(isBossDef('anchor')).toBe(true);
    expect(isBossDef('wren')).toBe(false);
  });

  it('End turn has spoken names for Skip and Confirm', () => {
    expect(END_ARIA.skip.length).toBeGreaterThan(0);
    expect(END_ARIA.confirm.length).toBeGreaterThan(0);
  });
});

describe('a gust on ice says the real distance (qa 7)', () => {
  const content = loadContent();
  const rules = createRules(content);
  /** The final at the first player turn; row 0 is ground, two ice tiles, then ground. */
  const iced = (): GameState => {
    const battle = rules.newBattle(setupForMap(content, 'the-eye', { seed: 'words3' }));
    const s = rules.applyAction({ version: 1, run: null, battle }, { type: 'confirmDeploy' }).state;
    const b = s.battle!;
    const kinds = ['ground', 'ice', 'ice', 'ground', 'ground', 'ground', 'ground', 'ground'];
    kinds.forEach((kind, x) => {
      b.tiles[x] = { kind: kind as 'ground' | 'ice', wet: 0, hits: 0 };
    });
    const wren = b.units.find((u) => u.id === 'wren')!;
    wren.x = 0;
    wren.y = 0;
    b.almanac.current = card({ kind: 'gust', axis: 'row', bands: [0], dir: 'E' });
    return s;
  };

  it('reads the slide from the forecast the rules made', () => {
    const s = iced();
    const b = s.battle!;
    const fc = rules.forecastTurn(s);
    expect(weatherMoves(fc.events)).toEqual([
      { unit: 'wren', steps: 3, slid: true, fell: false, bumped: false },
    ]);
    const now = t('words.move.line', {
      moves: t('words.move.slidesIce', { name: WREN, steps: 3 }),
    });
    expect(gustNow(b, fc.events)).toBe(now);
    expect(weatherShort(b.almanac.current!, b, fc.events)).toBe(now);
    expect(weatherEffect(b.almanac.current!, b, fc.events)).toBe(
      t('words.effect.gustNow', { base: t('words.effect.gustIce', { dir: dirE }), now }),
    );
    // And that is where the rules put her.
    const done = rules.applyAction(s, { type: 'endTurn' }).state.battle!;
    expect(done.units.find((u) => u.id === 'wren')).toMatchObject({ x: 3, y: 0 });
  });

  it('with no forecast it still warns that ice carries a unit on', () => {
    const b = iced().battle!;
    expect(weatherShort(b.almanac.current!, b, null)).toBe(t('words.short.gustIce', { dir: dirE }));
    expect(weatherShort(card({ kind: 'gust', dir: 'E' }))).toBe(
      t('words.short.gust', { dir: dirE }),
    );
  });

  it('a gust that moves no one keeps the plain line', () => {
    const s = iced();
    const b = s.battle!;
    b.almanac.current = card({ kind: 'gust', axis: 'row', bands: [1], dir: 'E' });
    const fc = rules.forecastTurn(s);
    expect(gustNow(b, fc.events)).toBeNull();
    expect(weatherShort(b.almanac.current, b, fc.events)).toBe(
      t('words.short.gustIce', { dir: dirE }),
    );
  });
});

describe('the Almanac on the last turn and with nothing to hide (qa 14)', () => {
  it('says nothing about a next card on the last turn of a timed battle', () => {
    const c = card({});
    expect(nextCardLine(c, false, { turn: 5, turnLimit: 5 })).toBeNull();
    expect(nextCardLine(c, false, { turn: 4, turnLimit: 5 })).toBe(t('words.nextCard.new'));
    // A boss fight has no last turn.
    expect(nextCardLine(c, false, { turn: 9, turnLimit: 0 })).toBe(t('words.nextCard.new'));
  });

  it('fog with nothing to hide does not also say it hides a mark', () => {
    const fog = card({ kind: 'fog', axis: null, bands: [], hide: 0 });
    expect(bandLabel(fog)).toBe(t('words.band.nothingToHide'));
    expect(weatherShort(fog)).toBe(t('words.short.fog'));
    expect(weatherEffect(fog)).toBe(t('words.effect.fog'));
  });
});

describe('the result panel (qa 9 to 12, 16)', () => {
  const battle = (over: Partial<BattleState>): BattleState =>
    ({
      ...battleOf(SITUATIONS[0]!),
      kind: 'battle',
      regionId: 'reedwater',
      glass: 4,
      glassMax: 7,
      stats: { kills: 3, housesHit: 2, wrightDamage: 0, wrightsDown: 0 },
      ...over,
    }) as BattleState;
  const run = (stage: string, mode = 'standard') => ({ glass: 5, glassMax: 7, stage, mode });
  const stat = (p: ReturnType<typeof resultPanel>, label: string) =>
    p.stats.find((x) => x.label === label)?.value;

  it('counts house hits in one framing, beside the glass (hud5)', () => {
    const b = battle({});
    const houses = b.tiles.filter((t) => t.kind === 'house');
    expect(houses.length).toBeGreaterThan(0);
    houses[0]!.hits = 2;
    const p = resultPanel('won', 'survived', b, run('reward'), 1);
    expect(p.stats.map((x) => x.label)).toEqual([
      t('words.stats.townHits'),
      t('words.stats.townLeft'),
      t('words.stats.beaten'),
    ]);
    expect(stat(p, t('words.stats.townHits'))).toBe('2');
    // The glass before the mending, then the mending to the run's glass (polish7, critic6 P2-1).
    expect(stat(p, t('words.stats.townLeft'))).toBe(t('words.stats.of', { n: 4, max: 7 }));
    expect(p.good).toBe(t('words.good.mended', { town: t('words.town'), n: 1, after: 5, max: 7 }));
    expect(p.foot).toBe(t('words.foot.saved'));
    expect(p.go).toBe(t('words.go.continue'));
    const lost = resultPanel('lost', 'glassEmpty', b, run('lost'), 0);
    expect(stat(lost, t('words.stats.townHits'))).toBe('2');
  });

  it('wrights eaten are counted as down, not as "Health lost 0"', () => {
    const b = battle({ stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 3 } });
    const p = resultPanel('lost', 'wrightsDown', b, run('lost'), 0);
    const down = t('words.stats.heroesDown');
    expect(stat(p, down)).toBe(t('words.stats.of', { n: 3, max: 3 }));
    expect(p.stats).toHaveLength(4);
    const hurt = battle({ stats: { kills: 0, housesHit: 0, wrightDamage: 4, wrightsDown: 1 } });
    const q = resultPanel('won', 'survived', hurt, run('reward'), 2);
    expect(stat(q, down)).toBe(t('words.stats.of', { n: 1, max: 3 }));
    // hearts18: hero damage is told by name in the heroes line (read from the heroes' own
    // health, below), not as a bare count: the four stats are town hits, town left, beaten, down.
    expect(q.stats).toHaveLength(4);
  });

  it("tells the heroes' health true and by name (hearts18)", () => {
    const b = battle({});
    const full = heroHealth(b);
    expect(full.every((h) => !h.down && h.hp === h.max)).toBe(true);
    expect(heroHealthLine(full)).toEqual({ text: t('words.heroes.allUnhurt'), hurt: false });
    expect(
      heroHealthLine([
        { id: 'wren', hp: 3, max: 3, down: false },
        { id: 'osric', hp: 2, max: 3, down: false },
        { id: 'hesper', hp: 0, max: 3, down: true },
      ]),
    ).toEqual({
      text: `${t('words.heroes.hurt', { name: OSRIC, hp: 2, max: 3 })} · ${t('words.heroes.down', { name: HESPER })}`,
      hurt: true,
    });
    expect(heroHealthLine([{ id: 'wren', hp: 3, max: 3, down: false }]).text).toBe(
      t('words.heroes.unhurt', { name: WREN }),
    );
    const osric = b.units.find((u) => u.id === 'osric');
    if (osric) osric.hp = 1;
    const osricHurt = t('words.heroes.hurt', { name: OSRIC, hp: 1, max: 3 });
    expect(heroHealthLine(heroHealth(b)).text).toContain(osricHurt);
    // The result panel carries the same line, so "Town full" never hides a hurt hero.
    expect(resultPanel('won', 'survived', b, run('reward'), 0).heroes.text).toContain(osricHurt);
  });

  it('after the final it offers the end, not a place to stop', () => {
    const won = resultPanel('won', 'engineBroken', battle({ kind: 'final' }), run('won'), 1);
    expect(won.title).toBe(t('words.result.engine.title'));
    expect(won.foot).toBe(t('words.foot.runWon'));
    expect(won.go).toBe(t('words.go.continue'));
    const lost = resultPanel('lost', 'wrightsDown', battle({ kind: 'final' }), run('lost'), 0);
    expect(lost.foot).toBe(t('words.foot.runLost'));
    expect(lost.go).toBe(t('words.go.seeRun'));
  });

  it('claims "Saved" only for a standard run that goes on', () => {
    expect(resultPanel('won', 'survived', battle({}), null, 0).foot).toBeNull();
    expect(resultPanel('lost', 'glassEmpty', battle({}), null, 0).foot).toBeNull();
    const daily = resultPanel('won', 'survived', battle({}), run('won', 'daily'), 0);
    expect(daily.foot).toBeNull();
    expect(daily.go).toBe(t('words.go.continue'));
  });

  it('"So close!" only for a real near miss (refine3 #10)', () => {
    const b = battle({ turn: 3, turnLimit: 5 });
    const foes = b.units.filter((u) => u.side === 'drowned');
    expect(foes.length).toBeGreaterThan(1);
    expect(nearMiss(b)).toBe(false);
    expect(resultPanel('lost', 'glassEmpty', b, run('lost'), 0).title).toBe(LOST_TITLE);
    // The last turn of a timed battle is close.
    expect(nearMiss(battle({ turn: 5, turnLimit: 5 }))).toBe(true);
    // One weak Drowned left is close.
    const last = { ...foes[0]!, hp: 1 };
    const nearly = battle({
      turn: 2,
      units: [...b.units.filter((u) => u.side !== 'drowned'), last],
    });
    expect(nearMiss(nearly)).toBe(true);
    expect(resultPanel('lost', 'glassEmpty', nearly, run('lost'), 0).title).toBe(
      t('words.result.near'),
    );
  });

  it('a loss says its cause in one line (D-030b)', () => {
    const b = battle({ turn: 3 });
    expect(lossCause('glassEmpty', b, 3)).toBe(t('words.loss.hits', { n: 3, turn: 3 }));
    expect(lossCause('glassEmpty', b, 1)).toBe(t('words.loss.hits', { n: 1, turn: 3 }));
    expect(lossCause('glassEmpty', b, 0)).toBe(t('words.loss.noHits', { turn: 3 }));
    expect(lossCause('wrightsDown', b, 2)).toBe(t('words.loss.wrightsDown', { turn: 3 }));
    const p = resultPanel('lost', 'glassEmpty', b, run('lost'), 0, { lastHits: 2 });
    // refine3 #10: turn 3 with the Drowned standing is no near miss.
    expect(p.title).toBe(LOST_TITLE);
    expect(p.note).toBe(t('words.loss.hits', { n: 2, turn: 3 }));
    // No region named on the loss panel: the Lowmere is the valley, not where battle 1 is fought.
    expect(resultPanel('lost', 'glassEmpty', b, run('lost'), 0).note).not.toContain(
      t('flow.strip.home').replace(/^The /, ''),
    );
    // A win keeps its own note.
    expect(resultPanel('won', 'survived', b, run('reward'), 0, { lastHits: 2 }).note).toBe(
      t('words.result.held.note'),
    );
  });

  it('offers Try again on every lost run battle, with Give up the run; the tutorial has no give-up (D-032)', () => {
    const b = battle({ turn: 3 });
    const once = resultPanel('lost', 'glassEmpty', b, run('lost'), 0, {
      lastHits: 3,
      retry: 'always',
    });
    expect(once.retry).toBe(RETRY_LABEL);
    expect(once.end).toBe(t('words.giveUp'));
    expect(once.foot).toBe(t('words.foot.retry'));
    const tut = resultPanel('lost', 'glassEmpty', b, run('lost'), 0, { retry: 'tutorial' });
    expect(tut.retry).toBe(RETRY_LABEL);
    expect(tut.end).toBeNull();
    expect(tut.foot).not.toBe(t('words.foot.runLost'));
    const none = resultPanel('lost', 'glassEmpty', b, run('lost'), 0, { retry: null });
    expect(none.retry).toBeNull();
    expect(none.foot).toBe(t('words.foot.runLost'));
    // A win never offers it.
    expect(
      resultPanel('won', 'survived', b, run('reward'), 0, { retry: 'always' }).retry,
    ).toBeNull();
  });

  it('names the region boss that fell', () => {
    // The boss is named by the region's id (words.bossName), never parsed from its label.
    const down = (_region: 'reedwater' | 'gale-cliffs' | 'rime-fens', key: string) =>
      t('words.result.bossDown', {
        name: tx(`words.bossName.${key}`),
        verb: tx(`words.bossEnd.${key}.verb`),
      });
    expect(resultWords('won', 'bossDefeated', 'reedwater').title).toBe(
      down('reedwater', 'dredger'),
    );
    expect(resultWords('won', 'bossDefeated', 'gale-cliffs').title).toBe(
      down('gale-cliffs', 'anchor'),
    );
    expect(resultWords('won', 'bossDefeated', 'rime-fens').title).toBe(down('rime-fens', 'choir'));
    expect(resultWords('won', 'bossDefeated').title).toBe(t('words.result.boss.title'));
    const b = battle({ kind: 'boss', regionId: 'gale-cliffs' });
    expect(resultPanel('won', 'bossDefeated', b, run('reward'), 1).title).toBe(
      down('gale-cliffs', 'anchor'),
    );
  });
});

describe('region bosses key off ids, not words', () => {
  it('every region has a boss key with a name in words.bossName', () => {
    for (const id of Object.keys(loadContent().regions)) {
      const key = regionBossKey(id);
      expect(key, id).not.toBe('');
      expect(tx(`words.bossName.${key}`), id).not.toBe('');
    }
    expect(regionBossKey(null)).toBe('');
    expect(regionBossKey('nowhere')).toBe('');
  });

  it('the fall banner and the result title follow the region id', () => {
    expect(regionBossKey('gale-cliffs')).toBe('anchor');
    expect(bossFallWords('bossDefeated', 'gale-cliffs', ['osric'])?.title).toBe(
      tx('words.bossFall.anchor.title'),
    );
    expect(resultWords('won', 'bossDefeated', 'drowned-bay').title).toBe(
      t('words.result.bossDown', {
        name: tx('words.bossName.maelstrom'),
        verb: t('words.result.downVerb'),
      }),
    );
  });
});

describe('the Engine wakes (qa 4)', () => {
  it('words the readout parts and the banner from the unit defs', () => {
    // The names are content (units.json); the words around them are the copy table's.
    const maelstrom = loadContent().units.maelstrom?.name ?? '?';
    const engine = loadContent().units.engine?.name ?? '?';
    const low = (s: string) => s.replace(/^The /, 'the ');
    expect(phaseWords('engine')).toEqual({
      breaks: t('words.phase.breaks', { name: low(maelstrom) }),
      wakes: t('words.phase.wakes', { name: low(engine) }),
      title: t('words.phase.title', { name: engine }),
      note: t('words.phase.note', {
        prev: maelstrom,
        note: t('words.phase.strikes', { n: 3, damage: 2 }),
      }),
    });
  });
});

describe("refusalLine: the rule first, in the ability's words (critic3 #9)", () => {
  const r = { min: 1, max: 4 };
  const why = (code: ReachCode, text: string) => ({ code, text });
  it('says the line, the reach or the ice plainly', () => {
    // The ability names, targets and reasons are the test's own inputs; the sentences are copy.
    expect(refusalLine('Rime', 'the Engine', why('notInLine', 'not in a line'), r)).toBe(
      t('words.refusal.straight', { ability: 'Rime' }),
    );
    expect(
      refusalLine('Bolt', null, why('outOfRange', 'out of range (6)'), { min: 1, max: 6 }),
    ).toBe(
      t('words.refusal.tooFar', {
        ability: 'Bolt',
        tiles: t('words.refusal.tiles', { max: 6, reach: '1-6' }),
      }),
    );
    expect(
      refusalLine('Gust', 'the beetle', why('tooClose', 'too close (2 to 3)'), { min: 2, max: 3 }),
    ).toBe(
      t('words.refusal.tooClose', {
        ability: 'Gust',
        tiles: t('words.refusal.tiles', { max: 3, reach: '2-3' }),
      }),
    );
    // kit17: Rime and the hurl want a unit, and the first one in line takes it.
    expect(refusalLine('Rime', null, why('nothingToFreeze', 'nothing to freeze there'), r)).toBe(
      t('words.refusal.noFreeze', { ability: 'Rime' }),
    );
    expect(
      refusalLine('Gust', null, why('nothingToHurl', 'nothing to hurl there'), { min: 1, max: 3 }),
    ).toBe(t('words.refusal.noHurl', { ability: 'Gust' }));
    expect(
      refusalLine('Rime', 'the Engine', why('firstInLine', 'the beetle is first in line'), r),
    ).toBe(
      t('words.refusal.cantReach', {
        ability: 'Rime',
        what: 'the Engine',
        why: 'the beetle is first in line',
      }),
    );
    expect(refusalLine('Bolt', null, why('blocked', 'blocked'), r)).toBe(
      t('words.refusal.blocked', { ability: 'Bolt', what: t('words.refusal.there') }),
    );
    // truth18: reached and refused, Rime says why (a boss, frozen, under water).
    expect(refusalLine('Rime', 'the Dredger', why('refused', "ice can't hold a boss"), r)).toBe(
      t('words.refusal.refused', {
        ability: 'Rime',
        what: 'the Dredger',
        why: "ice can't hold a boss",
      }),
    );
    expect(
      refusalLine('Rime', 'the beetle', why('refused', 'the beetle is already frozen'), r),
    ).toBe(
      t('words.refusal.refused', {
        ability: 'Rime',
        what: 'the beetle',
        why: 'the beetle is already frozen',
      }),
    );
  });

  it('picks the sentence by the reason code, not its words (copykeys2)', () => {
    // A reworded model.why line still gets the right sentence.
    expect(refusalLine('Rime', null, why('notInLine', 'off the lines'), r)).toBe(
      t('words.refusal.straight', { ability: 'Rime' }),
    );
    expect(refusalLine('Rime', 'the beetle', why('refused', 'it is ice already'), r)).toBe(
      t('words.refusal.refused', { ability: 'Rime', what: 'the beetle', why: 'it is ice already' }),
    );
  });
});

describe('riseWords (polish14)', () => {
  it('says the boss marks its blow before it strikes, not that it strikes next turn', () => {
    const w = riseWords('dredger');
    expect(w.title).toBe(t('words.rise.title', { name: loadContent().units.dredger?.name ?? '?' }));
    expect(w.note).not.toMatch(/next turn/i); // literal: a claim the note must never make
    expect(w.note).toBe(t('words.rise.note'));
    expect(w.note.length).toBeLessThanOrEqual(44);
  });
});

describe('fix25b: the stars line keeps proper nouns (panel23c bug 9)', () => {
  it("only the goal's first letter drops mid-sentence", () => {
    const line = starWords(2, 0, [
      { id: 'bonus', text: '', state: 'missed', kind: 'fallKill', n: 1 },
    ]);
    const goal = t('battle.bonus.goal.fallKill', { n: 1 });
    expect(line).toContain(goal.charAt(0).toLowerCase() + goal.slice(1));
    expect(line).not.toContain('drowned'); // literal: the unit's name stays capitalised
  });
});
