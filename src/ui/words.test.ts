import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from '../rules';
import { SITUATIONS, type Situation } from '../rules/situations/fixtures';
import type { AlmanacCard, BattleState, GameState, Unit } from '../rules/types';
import type { ReachCode } from '../scenes/battle-model';
import { battleOf } from './testing';

// The Anchor's health is content (balance2 tunes it): read it, and the health it is wounded at.
const anchorHp = loadContent().units.anchor?.hp as number;
const anchorWounded = Math.floor(anchorHp / 2);
const singerHp = loadContent().units.singer?.hp as number;

import {
  ABILITY_NAME,
  almanacBand,
  armorWords,
  bandLabel,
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
  resultPanel,
  resultWords,
  riseWords,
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
    expect(WRIGHT_NAME).toEqual({ wren: 'Wren', osric: 'Osric', hesper: 'Hesper' });
    expect(WRIGHT_ROLE.osric).toBe('Galewright');
    expect(WRIGHT_ABILITIES.osric).toEqual(['gust']);
    expect(ABILITY_NAME.bolt).toBe('Bolt');
    expect(UPGRADE_NAME.headwind).toBe('Headwind');
    expect(WEATHER_NAME.squall).toBe('Squall');
  });

  it('names Drowned and gives their tip', () => {
    expect(unitName('beetle')).toBe('Brine beetle');
    expect(unitShort('beetle')).toBe('beetle');
    expect(unitShort('maelstrom')).toBe('the maelstrom');
    expect(drownedNote('shellback')).toMatch(/Freeze it, then hit it/);
    expect(weatherTip('rain')).toBe('Wren: zap a soggy crowd.');
  });
});

describe('the Almanac in words', () => {
  it('labels bands 1-based', () => {
    // intro9: the words name the mark the board draws (ripples, arrows, snowflakes), no stripes.
    expect(bandLabel(card({ kind: 'rain', bands: [3] }))).toBe('On tiles with puddles');
    expect(bandLabel(card({ kind: 'gust', axis: 'col', bands: [1, 4] }))).toBe(
      'On tiles with arrows',
    );
    expect(bandLabel(card({ kind: 'frost', bands: [2] }))).toBe('On tiles with snowflakes');
    expect(
      bandLabel(card({ kind: 'squall', axis: null, bands: [], marks: [{ x: 1, y: 1 }] })),
    ).toBe('1 marked tile');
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
      'Nothing to hide',
    );
    expect(almanacBand(card({ wide: true, bands: [3, 4] }))).toMatch(
      /^On tiles with \w+ \(wide\)$/,
    );
  });

  it('says what a gust does and which way', () => {
    expect(weatherEffect(card({ kind: 'gust', dir: 'E' }))).toBe(
      'Everything on the arrows slides 1 tile down-right. Heavy ones hold.',
    );
  });
});

describe('turn words', () => {
  it('banners every step but the round end', () => {
    expect(stepBanner('player')?.title).toBe('Your turn');
    expect(stepBanner('roundEnd')).toBeNull();
  });
  it('labels turns and ordinals', () => {
    expect(turnLabel({ turn: 2, turnLimit: 5 })).toBe('Turn 2 of 5');
    expect(turnLabel({ turn: 2, turnLimit: 0 })).toBe('Turn 2');
    // refine3 #10: a boss battle names itself on the same line.
    expect(turnLabel({ turn: 3, turnLimit: 0, kind: 'boss' })).toBe('Turn 3 · Boss');
    expect([1, 2, 3, 4, 11, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '22nd']);
  });
  it('words the result', () => {
    expect(resultWords('lost', 'glassEmpty').title).toBe('So close!');
    expect(resultWords('won', 'survived').title).toBe('You held on!');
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
    expect(coldNote('anchor')).toBeNull();
    expect(coldNote('engine')).toBe('Ice can’t hold it.');
    expect(coldNote('dredger')).toBeNull();
  });

  it('the Dredger’s dig names the tiles it turns to water and who it hits', () => {
    const intent = { kind: 'line', dir: 'S', length: 4, damage: 1, dig: true } as const;
    const b = board([
      { id: 'd', def: 'dredger', x: 2, y: 2, intent },
      { id: 'w', def: 'wren', x: 2, y: 4 },
    ]);
    expect(intentWords(b, b.units[0]!, intent)).toBe(
      'Digs the 4 tiles it points at into water, 1 to each: Wren takes 1.',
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

  it('armor is said on the card, and that ice cracks it (truth15, depth18)', () => {
    expect(armorWords('shellback')).toBe('Armor 2: every hit does 2 less, until it is frozen.');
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
    expect(healthWords(a).text).toBe(`${anchorHp} / ${anchorHp} health`);
    a.hp = anchorWounded;
    expect(healthWords(a)).toMatchObject({
      wounded: false,
      woundedAt: null,
      text: `${anchorWounded} / ${anchorHp} health`,
    });
    expect(healthWords(s)).toMatchObject({
      woundedAt: null,
      text: `${singerHp} / ${singerHp} health`,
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
    expect(gustNow(b, fc.events)).toBe('Wren slides 3 on ice.');
    expect(weatherShort(b.almanac.current!, b, fc.events)).toBe('Wren slides 3 on ice.');
    expect(weatherEffect(b.almanac.current!, b, fc.events)).toBe(
      'Everything on the arrows slides 1 tile down-right, further on ice. Heavy ones hold. This turn: Wren slides 3 on ice.',
    );
    // And that is where the rules put her.
    const done = rules.applyAction(s, { type: 'endTurn' }).state.battle!;
    expect(done.units.find((u) => u.id === 'wren')).toMatchObject({ x: 3, y: 0 });
  });

  it('with no forecast it still warns that ice carries a unit on', () => {
    const b = iced().battle!;
    expect(weatherShort(b.almanac.current!, b, null)).toBe(
      'Wind slides units down-right, further on ice.',
    );
    expect(weatherShort(card({ kind: 'gust', dir: 'E' }))).toBe('Wind pushes units 1 down-right.');
  });

  it('a gust that moves no one keeps the plain line', () => {
    const s = iced();
    const b = s.battle!;
    b.almanac.current = card({ kind: 'gust', axis: 'row', bands: [1], dir: 'E' });
    const fc = rules.forecastTurn(s);
    expect(gustNow(b, fc.events)).toBeNull();
    expect(weatherShort(b.almanac.current, b, fc.events)).toBe(
      'Wind slides units down-right, further on ice.',
    );
  });
});

describe('the Almanac on the last turn and with nothing to hide (qa 14)', () => {
  it('says nothing about a next card on the last turn of a timed battle', () => {
    const c = card({});
    expect(nextCardLine(c, false, { turn: 5, turnLimit: 5 })).toBeNull();
    expect(nextCardLine(c, false, { turn: 4, turnLimit: 5 })).toBe('New weather next turn.');
    // A boss fight has no last turn.
    expect(nextCardLine(c, false, { turn: 9, turnLimit: 0 })).toBe('New weather next turn.');
  });

  it('fog with nothing to hide does not also say it hides a mark', () => {
    const fog = card({ kind: 'fog', axis: null, bands: [], hide: 0 });
    expect(bandLabel(fog)).toBe('Nothing to hide');
    expect(weatherShort(fog)).not.toMatch(/Hides/);
    expect(weatherEffect(fog)).not.toMatch(/Hides/);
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
    expect(stat(p, 'Houses standing')).toBeUndefined();
    expect(stat(p, 'Town hits')).toBe('2');
    // The glass before the mending, then the mending to the run's glass (polish7, critic6 P2-1).
    expect(stat(p, 'Town left')).toBe('4 / 7');
    expect(p.good).toBe('Town +1, now 5 / 7.');
    expect(p.foot).toBe('Progress saved. A good place for a break.');
    expect(p.go).toBe('Continue');
    const lost = resultPanel('lost', 'glassEmpty', b, run('lost'), 0);
    expect(stat(lost, 'Houses untouched')).toBeUndefined();
    expect(stat(lost, 'Town hits')).toBe('2');
  });

  it('wrights eaten are counted as down, not as "Health lost 0"', () => {
    const b = battle({ stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 3 } });
    const p = resultPanel('lost', 'wrightsDown', b, run('lost'), 0);
    expect(stat(p, 'Heroes down')).toBe('3 / 3');
    expect(stat(p, 'Hero damage')).toBeUndefined();
    const hurt = battle({ stats: { kills: 0, housesHit: 0, wrightDamage: 4, wrightsDown: 1 } });
    const q = resultPanel('won', 'survived', hurt, run('reward'), 2);
    expect(stat(q, 'Heroes down')).toBe('1 / 3');
    // hearts18: hero damage is told by name in the heroes line (read from the heroes' own
    // health, below), not as a bare count.
    expect(stat(q, 'Hero damage')).toBeUndefined();
  });

  it("tells the heroes' health true and by name (hearts18)", () => {
    const b = battle({});
    const full = heroHealth(b);
    expect(full.every((h) => !h.down && h.hp === h.max)).toBe(true);
    expect(heroHealthLine(full)).toEqual({ text: 'All heroes unhurt', hurt: false });
    expect(
      heroHealthLine([
        { id: 'wren', hp: 3, max: 3, down: false },
        { id: 'osric', hp: 2, max: 3, down: false },
        { id: 'hesper', hp: 0, max: 3, down: true },
      ]),
    ).toEqual({ text: 'Osric hurt (2/3) · Hesper down', hurt: true });
    expect(heroHealthLine([{ id: 'wren', hp: 3, max: 3, down: false }]).text).toBe('Wren unhurt');
    const osric = b.units.find((u) => u.id === 'osric');
    if (osric) osric.hp = 1;
    expect(heroHealthLine(heroHealth(b)).text).toContain('Osric hurt (1/3)');
    // The result panel carries the same line, so "Town full" never hides a hurt hero.
    expect(resultPanel('won', 'survived', b, run('reward'), 0).heroes.text).toContain('Osric hurt');
  });

  it('after the final it offers the end, not a place to stop', () => {
    const won = resultPanel('won', 'engineBroken', battle({ kind: 'final' }), run('won'), 1);
    expect(won.title).toBe('You broke the Engine!');
    expect(won.foot).toBe('The coast holds. You won the run!');
    expect(won.go).toBe('Continue');
    const lost = resultPanel('lost', 'wrightsDown', battle({ kind: 'final' }), run('lost'), 0);
    expect(lost.foot).toBe('The run ends here. Thanks for playing!');
    expect(lost.go).toBe('See the run');
  });

  it('claims "Saved" only for a standard run that goes on', () => {
    expect(resultPanel('won', 'survived', battle({}), null, 0).foot).toBeNull();
    expect(resultPanel('lost', 'glassEmpty', battle({}), null, 0).foot).toBeNull();
    const daily = resultPanel('won', 'survived', battle({}), run('won', 'daily'), 0);
    expect(daily.foot).toBeNull();
    expect(daily.go).toBe('Continue');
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
    expect(resultPanel('lost', 'glassEmpty', nearly, run('lost'), 0).title).toBe('So close!');
  });

  it('a loss says its cause in one line (D-030b)', () => {
    const b = battle({ turn: 3 });
    expect(lossCause('glassEmpty', b, 3)).toBe(
      '3 house hits on turn 3 were too much for the town. Tip: End turn warns you first.',
    );
    expect(lossCause('glassEmpty', b, 1)).toMatch(/^1 house hit on turn 3 was too much/);
    expect(lossCause('glassEmpty', b, 0)).toMatch(/^The town fell on turn 3\./);
    expect(lossCause('wrightsDown', b, 2)).toMatch(/^Your last hero went down on turn 3\./);
    const p = resultPanel('lost', 'glassEmpty', b, run('lost'), 0, { lastHits: 2 });
    // refine3 #10: turn 3 with the Drowned standing is no near miss.
    expect(p.title).toBe(LOST_TITLE);
    expect(p.note).toBe(
      '2 house hits on turn 3 were too much for the town. Tip: End turn warns you first.',
    );
    // No region named on the loss panel: the Lowmere is the valley, not where battle 1 is fought.
    expect(resultPanel('lost', 'glassEmpty', b, run('lost'), 0).note).not.toContain('Lowmere');
    // A win keeps its own note.
    expect(resultPanel('won', 'survived', b, run('reward'), 0, { lastHits: 2 }).note).not.toMatch(
      /hit on turn/,
    );
  });

  it('offers Try again on every lost run battle, with Give up the run; the tutorial has no give-up (D-032)', () => {
    const b = battle({ turn: 3 });
    const once = resultPanel('lost', 'glassEmpty', b, run('lost'), 0, {
      lastHits: 3,
      retry: 'always',
    });
    expect(once.retry).toBe(RETRY_LABEL);
    expect(once.end).toBe('Give up the run');
    expect(once.foot).toMatch(/No limit/);
    const tut = resultPanel('lost', 'glassEmpty', b, run('lost'), 0, { retry: 'tutorial' });
    expect(tut.retry).toBe(RETRY_LABEL);
    expect(tut.end).toBeNull();
    expect(tut.foot).not.toMatch(/ends/);
    const none = resultPanel('lost', 'glassEmpty', b, run('lost'), 0, { retry: null });
    expect(none.retry).toBeNull();
    expect(none.foot).toBe('The run ends here. Thanks for playing!');
    // A win never offers it.
    expect(
      resultPanel('won', 'survived', b, run('reward'), 0, { retry: 'always' }).retry,
    ).toBeNull();
  });

  it('names the region boss that fell', () => {
    expect(resultWords('won', 'bossDefeated', 'reedwater').title).toBe('The Dredger is down!');
    expect(resultWords('won', 'bossDefeated', 'gale-cliffs').title).toBe('The Anchor is down!');
    expect(resultWords('won', 'bossDefeated', 'rime-fens').title).toBe('The Choir falls silent!');
    expect(resultWords('won', 'bossDefeated').title).toBe('The boss is down!');
    const b = battle({ kind: 'boss', regionId: 'gale-cliffs' });
    expect(resultPanel('won', 'bossDefeated', b, run('reward'), 1).title).toBe(
      'The Anchor is down!',
    );
  });
});

describe('the Engine wakes (qa 4)', () => {
  it('words the readout parts and the banner from the unit defs', () => {
    expect(phaseWords('engine')).toEqual({
      breaks: 'breaks the Maelstrom',
      wakes: 'wakes the Engine',
      title: 'The Engine wakes',
      note: 'The Maelstrom is broken · Lightning on 3 tiles a turn now, 2 each',
    });
  });
});

describe("refusalLine: the rule first, in the ability's words (critic3 #9)", () => {
  const r = { min: 1, max: 4 };
  const why = (code: ReachCode, text: string) => ({ code, text });
  it('says the line, the reach or the ice plainly', () => {
    expect(refusalLine('Rime', 'the Engine', why('notInLine', 'not in a line'), r)).toBe(
      'Rime only goes straight.',
    );
    expect(
      refusalLine('Bolt', null, why('outOfRange', 'out of range (6)'), { min: 1, max: 6 }),
    ).toBe('Too far: Bolt reaches 1-6 tiles.');
    expect(
      refusalLine('Gust', 'the beetle', why('tooClose', 'too close (2 to 3)'), { min: 2, max: 3 }),
    ).toBe('Too close: Gust reaches 2-3 tiles.');
    // kit17: Rime and the hurl want a unit, and the first one in line takes it.
    expect(refusalLine('Rime', null, why('nothingToFreeze', 'nothing to freeze there'), r)).toBe(
      'Nothing to freeze there: Rime needs a unit.',
    );
    expect(
      refusalLine('Gust', null, why('nothingToHurl', 'nothing to hurl there'), { min: 1, max: 3 }),
    ).toBe('Nothing to hurl there: Gust needs a unit.');
    expect(
      refusalLine('Rime', 'the Engine', why('firstInLine', 'the beetle is first in line'), r),
    ).toBe("Rime can't reach the Engine: the beetle is first in line.");
    expect(refusalLine('Bolt', null, why('blocked', 'blocked'), r)).toBe("Bolt can't reach there.");
    // truth18: reached and refused, Rime says why (a boss, frozen, under water).
    expect(refusalLine('Rime', 'the Dredger', why('refused', "ice can't hold a boss"), r)).toBe(
      "Rime can't freeze the Dredger: ice can't hold a boss.",
    );
    expect(
      refusalLine('Rime', 'the beetle', why('refused', 'the beetle is already frozen'), r),
    ).toBe("Rime can't freeze the beetle: the beetle is already frozen.");
  });

  it('picks the sentence by the reason code, not its words (copykeys2)', () => {
    // A reworded model.why line still gets the right sentence.
    expect(refusalLine('Rime', null, why('notInLine', 'off the lines'), r)).toBe(
      'Rime only goes straight.',
    );
    expect(refusalLine('Rime', 'the beetle', why('refused', 'it is ice already'), r)).toBe(
      "Rime can't freeze the beetle: it is ice already.",
    );
  });
});

describe('riseWords (polish14)', () => {
  it('says the boss marks its blow before it strikes, not that it strikes next turn', () => {
    const w = riseWords('dredger');
    expect(w.title).toMatch(/rises$/);
    expect(w.note).not.toMatch(/next turn/i);
    expect(w.note).toMatch(/marks/);
    expect(w.note.length).toBeLessThanOrEqual(44);
  });
});
