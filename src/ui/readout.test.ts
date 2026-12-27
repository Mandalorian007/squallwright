import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { HEROES } from '../content/registry';
import { copyPattern } from '../content/testing';
import oldNeedles from '../game/daily/daily7-needles.json';
import { dailySetup } from '../game/daily/setup';
import { createRules } from '../rules';
import { risenOpening } from '../rules/testing';
import type { Action, AlmanacCard, GameEvent, GameState, Preview } from '../rules/types';
import { firstRunBattle } from '../scenes/flow';
import { endSubtitle, endTurnDelta, glassCost, readPreview } from './readout';
import { unitShort } from './words';

// The readout's words, from the copy table: the lead, then the parts joined by " · ".
const FC = t('readout.forecastLead');
const afterLead = (what: string) => t('readout.afterLead', { what });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const SAFE = t('readout.housesSafe');
const delta = (b: number, a: number) => t('readout.delta', { b, a });
const hits = (n: number) => t('readout.houseHits', { n });
const WREN = HEROES.wren.name;
const OSRIC = HEROES.osric.name;
const fallLine = (who: string) => t('hint.doom.fall', { who });

const state = { version: 1, run: null, battle: null } as unknown as GameState;
const prev = (events: GameEvent[], housesHit = 0, kills = 0): Preview => ({
  state,
  events,
  summary: { housesHit, kills, wrightDamage: 0, wrightsDown: 0 },
});
const dmg = (unit: string, amount: number): GameEvent =>
  ({
    type: 'damage',
    unit,
    at: { x: 0, y: 0 },
    source: 'bolt',
    base: amount,
    amount,
    hpBefore: 3,
    hpAfter: 3 - amount,
    mods: [],
  }) as GameEvent;

const hit = (): GameEvent =>
  ({
    type: 'houseHit',
    at: { x: 1, y: 1 },
    cause: 'attack',
    glassBefore: 4,
    glassAfter: 3,
  }) as GameEvent;

/** length12: Needles' deploy tiles moved off the wind stripes, so pin the Daily #7 squad where it stood. */
const OLD_DAILY7 = { wren: [3, 6], osric: [3, 4], hesper: [4, 4] } as Record<
  string,
  [number, number]
>;
function pinDaily7(s: GameState): GameState {
  const b = s.battle!;
  return {
    ...s,
    battle: {
      ...b,
      units: b.units.map((u) =>
        OLD_DAILY7[u.id] ? { ...u, x: OLD_DAILY7[u.id]![0], y: OLD_DAILY7[u.id]![1] } : u,
      ),
    },
  };
}

describe('readPreview', () => {
  it("leaves the action's own outcome to the ability panel (PM ruling: say it once)", () => {
    const r = readPreview(
      prev(
        [
          dmg('B1', 2),
          {
            type: 'death',
            unit: 'B1',
            at: { x: 1, y: 1 },
            side: 'drowned',
            def: 'beetle',
          } as GameEvent,
          dmg('S1', 1),
          { type: 'pushResisted', unit: 'S1', at: { x: 2, y: 2 }, dir: 'E', reason: 'braced' },
        ] as GameEvent[],
        0,
        1,
      ),
      false,
      { what: 'bolt', before: prev([hit()], 1), after: prev([], 0) },
    );
    expect(r.text).toBe(`${afterLead('bolt')} ${delta(1, 0)}`);
    expect(r.text).not.toMatch(copyPattern('outcome.kills', {}, { flags: 'i' }));
    expect(r.text).not.toMatch(copyPattern('readout.hurt', {}, { flags: 'i' }));
    expect(r.warn).toBe(false);
  });

  it('an action that ends the battle says so', () => {
    const won = readPreview(prev([{ type: 'battleWon', reason: 'survived' } as GameEvent]), false, {
      what: 'bolt',
    });
    expect(won.text).toBe(`${afterLead('bolt')} ${t('readout.won')}`);
  });

  it('a boss win names the boss, as a cleared shore says so (polish11)', () => {
    const boss = readPreview(
      prev([
        { type: 'death', unit: 'B', at: { x: 1, y: 1 }, side: 'drowned', def: 'dredger' },
        { type: 'battleWon', reason: 'bossDefeated' },
      ] as GameEvent[]),
      false,
      { what: 'bolt' },
    );
    expect(boss.text).toBe(cap(t('readout.bossWon', { boss: unitShort('dredger') })));
    const shore = readPreview(
      prev([{ type: 'battleWon', reason: 'shoreCleared' } as GameEvent]),
      false,
      { what: 'bolt' },
    );
    expect(shore.text).toBe(cap(t('readout.shoreWon')));
  });

  it('warns on a forecast house hit', () => {
    const r = readPreview(
      prev(
        [
          {
            type: 'houseHit',
            at: { x: 1, y: 1 },
            cause: 'attack',
            glassBefore: 4,
            glassAfter: 3,
          } as GameEvent,
        ],
        1,
      ),
      true,
    );
    expect(r.text).toBe(`${FC} ${hits(1)}`);
    expect(r.warn).toBe(true);
    expect(r.parts[0]?.tone).toBe('bad');
  });

  it('a safe forecast is calm', () => {
    const r = readPreview(prev([]), true);
    expect(r.text).toBe(`${FC} ${SAFE}`);
    expect(r.warn).toBe(false);
  });

  it('a losing forecast warns', () => {
    const r = readPreview(prev([{ type: 'battleLost', reason: 'glassEmpty' } as GameEvent]), true);
    expect(r.warn).toBe(true);
    expect(r.text).toContain(t('readout.lost'));
  });

  describe('an action read against the end-turn forecast (critic P1-2)', () => {
    const kill = prev([], 0, 2);
    it('leads with the action and says what it does to the forecast', () => {
      const r = readPreview(kill, false, {
        what: 'bolt',
        before: prev([hit(), hit()], 2),
        after: prev([], 0),
      });
      expect(r.text).toBe(`${afterLead('bolt')} ${delta(2, 0)}`);
      expect(r.lead).toBe(afterLead('bolt'));
      expect(r.parts.at(-1)?.tone).toBe('good');
      // Never "houses safe" beside a forecast that says houses will be hit.
      expect(r.text).not.toContain(SAFE);
    });
    it('says "still" when the action leaves the forecast as it was', () => {
      const r = readPreview(kill, false, {
        what: 'gust',
        before: prev([hit()], 1),
        after: prev([hit()], 1),
      });
      expect(r.text).toBe(`${afterLead('gust')} ${t('readout.still', { hits: hits(1) })}`);
      expect(r.parts.at(-1)?.tone).toBe('bad');
    });
    it('names a worse forecast and a lost battle', () => {
      const worse = readPreview(kill, false, {
        what: 'move',
        before: prev([], 0),
        after: prev([hit()], 1),
      });
      expect(worse.text).toBe(`${afterLead('move')} ${delta(0, 1)}`);
      const lost = readPreview(kill, false, {
        what: 'move',
        before: prev([], 0),
        after: prev([{ type: 'battleLost', reason: 'glassEmpty' } as GameEvent], 0),
      });
      // refine2: the forecast is right, but the turn is not over: a warning, not a verdict.
      expect(lost.text).toBe(cap(t('readout.afterLost')));
      expect(lost.warn).toBe(true);
    });
    it('says houses safe when both are calm, and nothing when a forecast is missing', () => {
      expect(
        readPreview(kill, false, { what: 'bolt', before: prev([]), after: prev([]) }).text,
      ).toBe(`${afterLead('bolt')} ${SAFE}`);
      const none = readPreview(kill, false, { what: 'bolt', before: prev([hit()], 1) });
      expect(none.text).toBe('');
      expect(none.lead).toBeNull();
    });
  });
});

describe('the end-turn forecast counts Drowned the weather hurts (qa 13)', () => {
  it('a Drowned that only bumped still counts as hurt in the end-turn forecast', () => {
    const r = readPreview(prev([{ ...dmg('B1', 1), source: 'bump' } as GameEvent]), true);
    expect(r.text).toBe(`${FC} ${SAFE} · ${t('readout.hurt', { n: 1 })}`);
  });
});

describe('end-turn harm to the wrights in an action readout (qa 3)', () => {
  const down = (unit: string): GameEvent => ({ type: 'wrightDown', unit }) as GameEvent;

  it('names a wright the turn would hurt after the action, changed or not', () => {
    const parts = endTurnDelta(prev([]), prev([dmg('wren', 2)]));
    expect(parts).toEqual([
      { text: SAFE, tone: 'good' },
      { text: `${WREN} takes 2`, tone: 'bad' }, // literal: "takes" is written in readout.ts
    ]);
    const same = endTurnDelta(prev([dmg('wren', 2)]), prev([dmg('wren', 2)]));
    expect(same.map((p) => p.text)).toEqual([SAFE, `${WREN} takes 2`]);
  });

  it('says down, and safe when the action gets a wright out of harm', () => {
    expect(endTurnDelta(prev([]), prev([down('osric')])).map((p) => p.text)).toEqual([
      SAFE,
      `${OSRIC} down`, // literal: "down" / "safe" are written in readout.ts
    ]);
    expect(endTurnDelta(prev([down('osric')]), prev([])).at(-1)).toEqual({
      text: `${OSRIC} safe`,
      tone: 'good',
    });
  });

  it('follows the houses in one clause', () => {
    const r = readPreview(prev([]), false, {
      what: 'move',
      before: prev([hit(), hit()], 2),
      after: prev([hit(), dmg('hesper', 1)], 1),
    });
    expect(r.text).toBe(`${afterLead('move')} ${delta(2, 1)} · ${HEROES.hesper.name} takes 1`);
  });
});

describe('the real rules on the-eye', () => {
  const content = loadContent();
  const rules = createRules(content);
  const calm: AlmanacCard = {
    kind: 'calm',
    wide: false,
    axis: null,
    bands: [],
    dir: null,
    marks: [],
    hide: 0,
  };
  /** The final at the player's first turn, with a calm card and Wren beside the ring. */
  const eye = (hp?: number): GameState => {
    const battle = rules.newBattle(setupForMap(content, 'the-eye', { seed: 'words3' }));
    const s = risenOpening(
      content,
      rules.applyAction({ version: 1, run: null, battle }, { type: 'confirmDeploy' }).state,
    );
    const b = s.battle!;
    b.almanac.current = calm;
    const wren = b.units.find((u) => u.id === 'wren')!;
    wren.x = 1;
    wren.y = 3;
    if (hp) b.units.find((u) => u.def === 'maelstrom')!.hp = hp;
    return s;
  };
  const read = (s: GameState, a: Action, what: string) => {
    const before = rules.forecastTurn(s);
    const p = rules.previewAction(s, a);
    const after = rules.forecastTurn(p.state);
    const r = readPreview(p, false, { what, before, after });
    // Preview equals result: the turn the words promise is the turn the rules resolve.
    const done = rules.applyAction(rules.applyAction(s, a).state, { type: 'endTurn' });
    return { r, after, done };
  };

  it("a move into the Maelstrom's ring says who goes down (qa 3)", () => {
    const s = eye();
    const a: Action = { type: 'move', unit: 'wren', x: 2, y: 3 };
    expect(rules.legalActions(s)).toContainEqual(a);
    const { r, after, done } = read(s, a, 'move');
    expect(r.text).toBe(`${afterLead('move')} ${SAFE} · ${WREN} down`);
    expect(r.parts.at(-1)?.tone).toBe('bad');
    expect(after.events.some((e) => e.type === 'wrightDown' && e.unit === 'wren')).toBe(true);
    expect(done.events.some((e) => e.type === 'wrightDown' && e.unit === 'wren')).toBe(true);
  });

  it('a move that stays clear of the ring adds nothing', () => {
    const s = eye();
    const { r } = read(s, { type: 'move', unit: 'wren', x: 0, y: 4 }, 'move');
    expect(r.text).toBe(`${afterLead('move')} ${SAFE}`);
  });
});

/**
 * truth6 (critic5 P1): a gust that throws a Drowned into a house cracks the glass on Confirm,
 * and the preview said only "still 2 houses hit". Every action's readout now leads with what it
 * costs now, read from the same preview run, and that forecast is the glass after Confirm.
 */
describe('the glass an action costs now (truth6)', () => {
  const rules = createRules(loadContent());
  /** A run's first battle at `seed`, deployed where the game puts the wrights. */
  const start = (seed: string): GameState => {
    let s = firstRunBattle(rules, seed);
    s = risenOpening(loadContent(), rules.applyAction(s, { type: 'confirmDeploy' }).state);
    expect(s.battle?.phase).toBe('player');
    return s;
  };
  const read = (s: GameState, a: Action) => {
    const p = rules.previewAction(s, a);
    const what = a.type === 'ability' ? a.ability : 'move';
    const ctx = {
      what,
      before: rules.forecastTurn(s),
      after: rules.forecastTurn(p.state),
      glassNow: s.battle!.glass,
    };
    return { p, r: readPreview(p, false, ctx), ctx };
  };

  it('Gust into a house: "Costs 1 heart now", and Confirm costs exactly that', () => {
    // D-032: The Cut's opening, where Gust throws a Drowned into a house (stars18: Sea-wall's houses moved off the spawn edge).
    const battle = rules.newBattle(setupForMap(loadContent(), 'the-cut', { seed: 'p' }));
    const s = risenOpening(loadContent(), rules.autoDeploy({ run: null, battle } as GameState));
    const a: Action = { type: 'ability', unit: 'osric', ability: 'gust', x: 3, y: 1 };
    expect(rules.legalActions(s)).toContainEqual(a);
    const { p, r, ctx } = read(s, a);
    const glass = s.battle!.glass;
    const done = rules.applyAction(s, a).state.battle!.glass;
    expect(p.events.some((e) => e.type === 'houseHit')).toBe(true);
    expect(glassCost(p, glass)).toBe(1);
    expect(glass - r.glassCost).toBe(done);
    const n = ctx.after.summary.housesHit;
    expect(r.text).toBe(
      `${cap(t('readout.costsNow', { n: 1 }))} · ${n > 0 ? t('readout.then', { hits: hits(n) }) : t('readout.thenSafe')}`,
    );
    expect(r.parts[0]?.tone).toBe('bad');
  });

  it("with no state to read, the cost is the preview's own house hits", () => {
    const p = prev([hit()], 1);
    expect(glassCost(p)).toBe(1);
    expect(
      readPreview(p, false, { what: 'gust', before: prev([], 0), after: prev([], 0) }).text,
    ).toBe(`${cap(t('readout.costsNow', { n: 1 }))} · ${t('readout.thenSafe')}`);
  });

  it('a forecast never carries a cost now', () => {
    expect(readPreview(prev([hit()], 1), true).glassCost).toBe(0);
  });

  it('audit: every move and ability, also after each move, forecasts the glass Confirm leaves', () => {
    let costly = 0;
    let checked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s0 = start(`seed-${seed}`);
      const bases = [s0];
      for (const m of rules.legalActions(s0)) {
        if (m.type === 'move') bases.push(rules.applyAction(s0, m).state);
      }
      for (const s of bases) {
        for (const a of rules.legalActions(s)) {
          if (a.type !== 'move' && a.type !== 'ability') continue;
          const { r } = read(s, a);
          const done = rules.applyAction(s, a).state.battle!.glass;
          expect(s.battle!.glass - r.glassCost, JSON.stringify(a)).toBe(done);
          expect(
            copyPattern('readout.costsNow', {}, { flags: 'i' }).test(r.text),
            JSON.stringify(a),
          ).toBe(r.glassCost > 0);
          checked++;
          if (r.glassCost > 0) costly++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    // length12: the six-beetle Millrace puts fewer houses in reach on turn 1.
    expect(costly).toBeGreaterThan(5);
  });
});

/**
 * critic9 P1 (ux10): Wren's bolt chained through the water Osric stood in and downed him, while
 * the top line read "Osric safe" (only the turn's end was counted). The action's own harm to a
 * wright is now summed with the turn's end.
 */
describe("the action's own harm to a wright (ux10)", () => {
  const rules = createRules(loadContent());

  it('a chain through the water Osric stands in shocks him for 1, and the line says so (kit17)', () => {
    let s = firstRunBattle(rules, 'seed-3');
    s = risenOpening(loadContent(), rules.applyAction(s, { type: 'confirmDeploy' }).state);
    const b = s.battle!;
    const at = (x: number, y: number) => b.tiles[y * b.width + x]!;
    const foe = b.units.find((u) => u.side === 'drowned')!;
    const osric = b.units.find((u) => u.id === 'osric')!;
    const wren = b.units.find((u) => u.id === 'wren')!;
    // Clear the board but for Wren, Osric and one Drowned; Osric beside it, both in water.
    b.units = b.units.filter((u) => u === foe || u === osric || u === wren);
    b.spawns = [];
    const ox = foe.x + (foe.x < b.width - 1 ? 1 : -1);
    osric.x = ox;
    osric.y = foe.y;
    osric.hp = 1;
    for (const [x, y] of [
      [foe.x, foe.y],
      [ox, foe.y],
    ] as const) {
      at(x, y).kind = 'water';
      at(x, y).wet = 0;
    }
    // Wren anywhere she can bolt the Drowned from.
    const bolt: Action = { type: 'ability', unit: 'wren', ability: 'bolt', x: foe.x, y: foe.y };
    let found = false;
    for (let y = 0; y < b.height && !found; y++) {
      for (let x = 0; x < b.width && !found; x++) {
        if (b.units.some((u) => u !== wren && u.x === x && u.y === y)) continue;
        if (at(x, y).kind !== 'ground') continue;
        wren.x = x;
        wren.y = y;
        found = rules.legalActions(s).some((a) => JSON.stringify(a) === JSON.stringify(bolt));
      }
    }
    expect(found).toBe(true);

    const before = rules.forecastTurn(s);
    const p = rules.previewAction(s, bolt);
    const after = rules.forecastTurn(p.state);
    const r = readPreview(p, false, { what: 'bolt', before, after, glassNow: b.glass });
    const done = rules.applyAction(s, bolt);
    // kit17 (R-0.4): the bolt shocks Osric for 1, in the preview and in the result, and the
    // line warns before the tap.
    expect(p.events.some((e) => e.type === 'wrightDown' && e.unit === 'osric')).toBe(true);
    expect(done.events.some((e) => e.type === 'wrightDown' && e.unit === 'osric')).toBe(true);
    expect(r.text).toContain(`${OSRIC} down`);
  });

  it('sums the action and the turn end into one clause per wright', () => {
    const r = readPreview(prev([dmg('wren', 1)]), false, {
      what: 'bolt',
      before: prev([]),
      after: prev([dmg('wren', 2)]),
    });
    expect(r.text).toBe(`${afterLead('bolt')} ${SAFE} · ${WREN} takes 3`);
    const won = readPreview(
      prev([dmg('osric', 1), { type: 'battleWon', reason: 'shoreCleared' } as GameEvent]),
      false,
      { what: 'bolt' },
    );
    expect(won.text).toBe(`${cap(t('readout.shoreWon'))} · ${OSRIC} takes 1`);
  });
});

describe('hint9: the forecast warns of a hero the wind drops into a chasm', () => {
  const fall = (unit: string): GameEvent[] => [
    {
      type: 'push',
      unit,
      from: { x: 2, y: 4 },
      to: { x: 1, y: 4 },
      dir: 'W',
      cause: 'weather',
    } as GameEvent,
    { type: 'fall', unit, at: { x: 1, y: 4 } } as GameEvent,
    { type: 'wrightDown', unit } as GameEvent,
  ];

  it('leads with "Wren will fall!", warns, and End turn says so', () => {
    const r = readPreview(prev(fall('wren')), true);
    expect(r.alert).toBe(fallLine(WREN));
    expect(r.warn).toBe(true);
    expect(r.parts[0]).toEqual({ text: fallLine(WREN), tone: 'bad' });
    expect(r.text).toBe(`${FC} ${fallLine(WREN)} · ${SAFE}`);
    expect(endSubtitle(r)).toBe(fallLine(WREN));
  });

  it('fix25b: a lost forecast reads the short "battle lost" under End turn', () => {
    const r = readPreview(prev([{ type: 'battleLost' } as GameEvent], 3), true);
    expect(r.parts[0]?.text).toBe(t('readout.lost'));
    expect(endSubtitle(r)).toBe(t('readout.endLost'));
  });

  it('a hero hurt warns too; a clean turn reads Houses safe', () => {
    const hurt = readPreview(prev([dmg('osric', 1)]), true);
    expect(hurt.alert).toBeNull();
    expect(hurt.warn).toBe(true);
    expect(endSubtitle(hurt)).toBe(`${OSRIC} takes 1`);
    const clean = readPreview(prev([]), true);
    expect(clean.warn).toBe(false);
    expect(endSubtitle(clean)).toBe(t('readout.housesSafeCap'));
  });

  it('the real Daily #7 forecast after the old hinted turn says Wren will fall', () => {
    // stars18: Needles' houses and openings moved off the spawn edge; Daily #7 keeps the old board.
    const live = loadContent();
    // regions2: the squall's pool grew and its deal moved; keep Daily #7 on Needles.
    const regions = Object.fromEntries(
      Object.entries(live.regions).map(([id, r]) => [
        id,
        { ...r, mapPool: id === 'gale-cliffs' ? ['needles'] : id === 'reedwater' ? r.mapPool : [] },
      ]),
    );
    const content = {
      ...live,
      regions,
      maps: { ...live.maps, needles: { ...live.maps.needles, ...oldNeedles } },
    } as typeof live;
    const rules = createRules(content);
    const setup = dailySetup(content, '2026-12-21');
    let s: GameState = pinDaily7(
      risenOpening(
        content,
        rules.autoDeploy({
          version: 1,
          run: null,
          battle: rules.newBattle(setup.battle),
        }),
      ),
    );
    for (const a of [
      { type: 'ability', unit: 'osric', ability: 'gust', x: 4, y: 4 }, // kit11: nudges Hesper east
      { type: 'ability', unit: 'hesper', ability: 'rime', x: 5, y: 5 },
      { type: 'move', unit: 'wren', x: 2, y: 4 },
      { type: 'ability', unit: 'wren', ability: 'bolt', x: 2, y: 2 },
    ] as Action[])
      s = rules.applyAction(s, a).state;
    const r = readPreview(rules.forecastTurn(s), true);
    expect(r.alert).toBe(fallLine(WREN));
    // Forecast equals result.
    const ev = rules.applyAction(s, { type: 'endTurn' }).events;
    expect(ev.some((e) => e.type === 'wrightDown' && e.unit === 'wren')).toBe(true);
  });
});

// fix25a (panel23c #4): an action that meets, advances or loses the bonus goal says so.
describe('fix25a: the bonus tag on a preview', () => {
  const battle = (bonus: Record<string, unknown>, o: Record<string, unknown> = {}) =>
    ({ turn: 2, phase: 'player', bonus, units: [], ...o }) as unknown as NonNullable<
      GameState['battle']
    >;
  const withAfter = (after: NonNullable<GameState['battle']>): Preview => ({
    ...prev([]),
    state: { ...state, battle: after },
  });
  it('earns, +1 and loses each add their tag, after the rest', () => {
    const fall = { kind: 'fallKill', n: 2, count: 0 };
    const plus = readPreview(withAfter(battle({ ...fall, count: 1 })), false, {
      what: 'gust',
      bonusFrom: battle(fall),
    });
    expect(plus.parts.at(-1)).toEqual({ text: t('battle.bonus.tag.plus'), tone: 'good' });
    const earns = readPreview(withAfter(battle({ ...fall, count: 2, done: true })), false, {
      what: 'gust',
      bonusFrom: battle({ ...fall, count: 1 }),
    });
    expect(earns.text).toContain(t('battle.bonus.tag.earns'));
    const noHurt = { kind: 'noHurt', count: 0 };
    const loses = readPreview(withAfter(battle({ ...noHurt, failed: true })), true, {
      what: '',
      bonusFrom: battle(noHurt),
    });
    expect(loses.parts.at(-1)).toEqual({ text: t('battle.bonus.tag.loses'), tone: 'bad' });
  });
  it('no tag with no change, or with no battle to read against', () => {
    const fall = { kind: 'fallKill', n: 2, count: 0 };
    const none = readPreview(withAfter(battle(fall)), false, {
      what: 'gust',
      bonusFrom: battle(fall),
    });
    expect(none.text).not.toContain('★');
    const bare = readPreview(withAfter(battle({ ...fall, count: 1 })), false, { what: 'gust' });
    expect(bare.text).not.toContain('★');
  });
});
