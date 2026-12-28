import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { t } from '../content/copy';
import { escapeRe } from '../content/testing';
import { createRules } from '../rules';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { Action, GameEvent, GameState } from '../rules/types';
import {
  downWord,
  heroDownLine,
  heroDowns,
  keepStar,
  outcomeChips,
  outcomeParts,
  outcomeWords,
} from './outcome';
import { battleOf } from './testing';
import { dirWord, phaseWords, unitShort } from './words';

const rules = createRules(loadContent());
/** The verb a kill is told with ("kills"), read from the copy table. */
const KILLS = escapeRe(t('outcome.kills', { who: '' }).trim());
/** The words open on a capital: "Hits the beetle for 2". */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A unit as the outcome words name it: "the beetle" (a name from units.json, not copy). */
const whoOf = (u: { def: string; side: string }) => {
  const n = unitShort(u.def);
  return u.side === 'wright' || n.startsWith('the ') ? n : `the ${n}`;
};

describe('outcomeWords', () => {
  it('names every unit an ability preview kills or hurts, and nothing the rules did not', () => {
    let seen = 0;
    for (const sit of SITUATIONS) {
      const state: GameState = { version: 1, run: null, battle: battleOf(sit) };
      const b = state.battle;
      if (!b) continue;
      for (const a of rules.legalActions(state)) {
        if (a.type !== 'ability') continue;
        const p = rules.previewAction(state, a);
        const words = outcomeWords(b, p.events, a.ability === 'draft' ? 'pulls' : 'pushes');
        expect(words.length).toBeGreaterThan(0);
        const kills = p.events.filter((e) => e.type === 'death' && e.side === 'drowned').length;
        // Two of a kind read once, with a count: "kills 2 beetles" (refine2 #9).
        const said = [...words.matchAll(new RegExp(`${KILLS} (\\d+ )?`, 'gi'))].reduce(
          (n, m) => n + (m[1] ? Number(m[1]) : 1),
          0,
        );
        // fix26a: a chasm drop is told as a drop ("drops the beetle into the chasm").
        const drop = escapeRe(t('outcome.dropsChasm', { who: '' }).split('  ')[0]!.trim());
        const drops = [...words.matchAll(new RegExp(drop, 'gi'))].length;
        expect(said + drops).toBe(kills);
        expect(words.toLowerCase().split(' · ').length).toBe(
          new Set(words.toLowerCase().split(' · ')).size,
        );
        const touched = p.events.some(
          (e) =>
            (e.type === 'damage' && e.amount > 0) ||
            ['death', 'freeze', 'push', 'pushResisted', 'pushEdge', 'houseHit', 'eaten'].includes(
              e.type,
            ) ||
            (e.type === 'tile' && e.to === 'ice'),
        );
        expect(words === cap(t('outcome.touchesNone'))).toBe(!touched);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('reads a hit, a kill, a push and a hurt wright', () => {
    const state: GameState = {
      version: 1,
      run: null,
      battle: battleOf(SITUATIONS[0] as (typeof SITUATIONS)[number]),
    };
    const b = state.battle;
    if (!b) throw new Error('no battle');
    const foe = b.units.find((u) => u.side === 'drowned');
    const wren = b.units.find((u) => u.id === 'wren');
    if (!foe || !wren) throw new Error('fixture');
    const at = { x: foe.x, y: foe.y };
    const dmg = (unit: string, amount: number): GameEvent => ({
      type: 'damage',
      unit,
      at,
      source: 'bolt' as never,
      base: amount,
      amount,
      hpBefore: 3,
      hpAfter: 3 - amount,
      mods: [],
    });
    const ev: GameEvent[] = [
      dmg(foe.id, 2),
      { type: 'push', unit: foe.id, from: at, to: at, dir: 'N', cause: 'gust' as never },
      dmg(wren.id, 1),
    ];
    const words = outcomeWords(b, ev);
    const who = whoOf(foe);
    // "pushes" and the push's shape are the outcome module's own words, not the copy table's.
    expect(words).toBe(
      [
        cap(t('outcome.hitsFor', { who, n: 2 })),
        `pushes ${who} ${dirWord('N')}`,
        t('outcome.hitsFor', { who: whoOf(wren), n: 1 }),
      ].join(' · '),
    );
    const killed = outcomeWords(b, [
      dmg(foe.id, 2),
      { type: 'death', unit: foe.id, at, side: 'drowned', def: foe.def },
    ]);
    expect(killed).toBe(cap(t('outcome.kills', { who })));
  });

  it('names a shatter: a hit on a frozen Drowned (ux10, critic9)', () => {
    const state: GameState = {
      version: 1,
      run: null,
      battle: battleOf(SITUATIONS[0] as (typeof SITUATIONS)[number]),
    };
    const b = state.battle!;
    const foe = b.units.find((u) => u.side === 'drowned')!;
    const at = { x: foe.x, y: foe.y };
    const hit = (amount: number, source = 'bolt'): GameEvent =>
      ({
        type: 'damage',
        unit: foe.id,
        at,
        source,
        base: amount - 2,
        amount,
        hpBefore: 4,
        hpAfter: 4 - amount,
        mods: ['shatter'],
      }) as GameEvent;
    const death: GameEvent = { type: 'death', unit: foe.id, at, side: 'drowned', def: foe.def };
    const who = whoOf(foe);
    expect(outcomeWords(b, [hit(4), death])).toBe(cap(t('outcome.shattersKills', { who })));
    expect(outcomeWords(b, [hit(3)])).toBe(cap(t('outcome.shattersFor', { who, n: 3 })));
    expect(outcomeWords(b, [hit(3, 'bump')])).toBe(cap(t('outcome.bumpsShatters', { who, n: 3 })));
  });

  it('says how far a slide goes, what a bump costs, and when nothing moves', () => {
    const state: GameState = {
      version: 1,
      run: null,
      battle: battleOf(SITUATIONS[0] as (typeof SITUATIONS)[number]),
    };
    const b = state.battle;
    if (!b) throw new Error('no battle');
    const foe = b.units.find((u) => u.side === 'drowned');
    if (!foe) throw new Error('fixture');
    const at = { x: foe.x, y: foe.y };
    const step = (cause: string): GameEvent => ({
      type: 'push',
      unit: foe.id,
      from: at,
      to: at,
      dir: 'E',
      cause: cause as never,
    });
    const who = whoOf(foe);
    const E = dirWord('E');
    // "Pushes/Pulls … tiles … on ice" are the outcome module's own words; the direction is copy.
    expect(outcomeWords(b, [step('gust'), step('slide'), step('slide')])).toBe(
      `Pushes ${who} 3 tiles ${E} on ice`,
    );
    expect(outcomeWords(b, [step('draft'), step('draft')], 'pulls')).toBe(
      `Pulls ${who} 2 tiles ${E}`,
    );
    const bump: GameEvent = {
      type: 'damage',
      unit: foe.id,
      at,
      source: 'bump',
      base: 1,
      amount: 1,
      hpBefore: 3,
      hpAfter: 2,
      mods: [],
    };
    expect(outcomeWords(b, [bump])).toBe(cap(t('outcome.bumps', { who, n: 1 })));
    expect(outcomeWords(b, [step('gust'), bump])).toBe(
      `Pushes ${who} ${E} · ${t('outcome.bumps', { who, n: 1 })}`,
    );
    expect(outcomeWords(b, [{ type: 'pushEdge', unit: foe.id, at, dir: 'E' }])).toBe(
      cap(t('outcome.nothingMoves')),
    );
  });

  it('fix26a (panel23d bug 2): a chasm drop and a slam into the rim are told apart', () => {
    const state: GameState = {
      version: 1,
      run: null,
      battle: battleOf(SITUATIONS[0] as (typeof SITUATIONS)[number]),
    };
    const b = state.battle;
    if (!b) throw new Error('no battle');
    const foe = b.units.find((u) => u.side === 'drowned');
    if (!foe) throw new Error('fixture');
    const at = { x: foe.x, y: foe.y };
    const who = whoOf(foe);
    const E = dirWord('E');
    const push: GameEvent = {
      type: 'push',
      unit: foe.id,
      from: at,
      to: at,
      dir: 'E',
      cause: 'gust',
    };
    const death: GameEvent = { type: 'death', unit: foe.id, at, side: 'drowned', def: foe.def };
    const slam = (hpAfter: number): GameEvent => ({
      type: 'damage',
      unit: foe.id,
      at,
      source: 'bump',
      base: 3,
      amount: 3,
      hpBefore: hpAfter + 3,
      hpAfter,
      mods: [],
    });
    const edge: GameEvent = { type: 'pushEdge', unit: foe.id, at, dir: 'E' };
    // Into a chasm: a drop, not a plain kill.
    expect(outcomeWords(b, [push, { type: 'fall', unit: foe.id, at }, death])).toBe(
      cap(t('outcome.dropsChasm', { who })),
    );
    // Into the board's rim: a slam that kills, or a slam that hurts. Never "drops".
    expect(outcomeWords(b, [push, edge, slam(0), death])).toBe(cap(t('outcome.rimKills', { who })));
    expect(outcomeWords(b, [push, edge, slam(1)])).toBe(
      `Pushes ${who} ${E} · ${t('outcome.rimBumps', { who, n: 3 })}`,
    );
  });

  it('the bolt that breaks the Maelstrom says it wakes the Engine (qa 4)', () => {
    const content = loadContent();
    const s0: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle(setupForMap(content, 'the-eye', { seed: 'words3' })),
    };
    const start = rules.applyAction(s0, { type: 'confirmDeploy' }).state;
    const b = start.battle;
    const boss = b?.units.find((u) => u.def === 'maelstrom');
    const wren = b?.units.find((u) => u.id === 'wren');
    if (!b || !boss || !wren) throw new Error('fixture');
    boss.hp = 1;
    wren.x = 1;
    wren.y = 3;
    const p = rules.previewAction(start, {
      type: 'ability',
      unit: 'wren',
      ability: 'bolt',
      x: 3,
      y: 3,
    });
    const phase = phaseWords('engine');
    if (!phase) throw new Error('no phase words');
    expect(outcomeWords(b, p.events)).toMatch(
      new RegExp(`^${escapeRe(`${cap(phase.breaks)} · ${phase.wakes}`)}`),
    );
  });
});

describe('outcomeChips (refine3 #8)', () => {
  it('turns every ability preview into 1 to max icon-and-number chips, kills matching the events', () => {
    for (const sit of SITUATIONS) {
      const state: GameState = { version: 1, run: null, battle: battleOf(sit) };
      const b = state.battle;
      if (!b) continue;
      for (const a of rules.legalActions(state)) {
        if (a.type !== 'ability') continue;
        const p = rules.previewAction(state, a);
        const all = outcomeChips(b, p.events, 9);
        const two = outcomeChips(b, p.events, 2);
        expect(all.length).toBeGreaterThan(0);
        expect(two.length).toBeLessThanOrEqual(2);
        expect(two).toEqual(all.slice(0, 2));
        for (const c of all) expect(c.text.length).toBeLessThanOrEqual(9);
        const kills = new Set(
          p.events
            .filter(
              (e) =>
                (e.type === 'death' || e.type === 'eaten') &&
                b.units.find((u) => u.id === e.unit)?.side !== 'wright',
            )
            .map((e) => (e as { unit: string }).unit),
        ).size;
        const skull = all.find((c) => c.kind === 'kills');
        expect(skull ? Number(skull.text) : 0).toBe(kills);
      }
    }
  });

  it('says No effect for nothing, and puts a house hit first', () => {
    const b = battleOf(SITUATIONS[0]!);
    expect(outcomeChips(b, [])).toEqual([
      { icon: null, text: t('outcome.noEffect'), tone: 'plain', kind: 'none' },
    ]);
    const ev = [{ type: 'houseHit' } as unknown as GameEvent];
    expect(outcomeChips(b, ev)[0]).toMatchObject({ icon: 'house', text: '−1', tone: 'bad' });
  });

  it('reads a Rime on a wright as Shields, not No effect (integrate refine4, hint4)', () => {
    const b = battleOf(SITUATIONS[0]!);
    const hero = b.units.find((u) => u.side === 'wright')!;
    const ev = [{ type: 'freeze', unit: hero.id } as unknown as GameEvent];
    expect(outcomeChips(b, ev)).toEqual([
      { icon: 'rime', text: 'Shields', tone: 'good', kind: 'shields' },
    ]);
    // rime17 (kit17): the words say it too, in plain ink, never a coral "freezes Wren".
    const words = outcomeParts(b, ev);
    expect(words).toEqual([
      { text: cap(t('outcome.shields', { who: whoOf(hero) })), tone: 'plain' },
    ]);
  });
});

describe('ally8: the preview warns before a hero goes down', () => {
  const NAME = (id: string) => id[0]!.toUpperCase() + id.slice(1);
  /** Situation 4: Hesper walks to the chasm's lip, Osric lines up behind her on row 2. */
  function lipOfTheChasm(): GameState {
    const sit = SITUATIONS.find((s) => s.id === 4)!;
    let g: GameState = { version: 1, run: null, battle: battleOf(sit) };
    for (const a of [
      { type: 'move', unit: 'hesper', x: 4, y: 2 },
      { type: 'move', unit: 'osric', x: 2, y: 2 },
    ] as Action[]) {
      expect(rules.legalActions(g)).toContainEqual(a);
      g = rules.applyAction(g, a).state;
    }
    return g;
  }

  it("Osric's Gust east blows Hesper into the chasm: FALLS!, a red line, a skull chip", () => {
    const g = lipOfTheChasm();
    const b = g.battle!;
    // kit11: Gust takes the first unit ahead (Hesper, 2 east) and nudges a hero 1 tile.
    const gust: Action = { type: 'ability', unit: 'osric', ability: 'gust', x: 4, y: 2 };
    const p = rules.previewAction(g, gust);
    const downs = heroDowns(b.units, p.events);
    expect(downs).toEqual([{ id: 'hesper', x: 4, y: 2, falls: true }]);
    expect(downWord(downs[0]!)).toBe('FALLS!');
    expect(heroDownLine(downs, NAME)).toBe(t('outcome.heroFalls', { name: 'Hesper' }));
    const hero = outcomeChips(b, p.events, 4).find((c) => c.kind === 'hero');
    expect(hero).toMatchObject({ icon: 'skull', text: 'Down', tone: 'bad' });
    // The preview is the result: the same action applied downs the same hero.
    const r = rules.applyAction(g, gust);
    expect(heroDowns(b.units, r.events)).toEqual(downs);
  });

  it('a gust that downs nobody raises no warning', () => {
    const g = lipOfTheChasm();
    const p = rules.previewAction(g, {
      type: 'ability',
      unit: 'osric',
      ability: 'gust',
      x: 2,
      y: 0,
    });
    expect(heroDowns(g.battle!.units, p.events)).toEqual([]);
    expect(heroDownLine([], NAME)).toBeNull();
  });

  it('lethal damage reads DOWN!, and two heroes read as one line', () => {
    const units = [
      { id: 'wren', x: 1, y: 1, side: 'wright' },
      { id: 'hesper', x: 2, y: 1, side: 'wright' },
      { id: 'd1', x: 3, y: 1, side: 'drowned' },
    ];
    const ev = [
      { type: 'death', unit: 'd1', at: { x: 3, y: 1 }, side: 'drowned', def: 'beetle' },
      { type: 'death', unit: 'wren', at: { x: 1, y: 1 }, side: 'wright', def: 'wren' },
      { type: 'wrightDown', unit: 'wren' },
      { type: 'fall', unit: 'hesper', at: { x: 3, y: 1 } },
      { type: 'wrightDown', unit: 'hesper' },
      { type: 'wrightDown', unit: 'hesper' },
    ] as GameEvent[];
    const downs = heroDowns(units, ev);
    expect(downs.map((d) => [d.id, downWord(d)])).toEqual([
      ['wren', 'DOWN!'],
      ['hesper', 'FALLS!'],
    ]);
    expect(heroDownLine(downs, NAME)).toBe(
      t('outcome.heroesDown', { names: 'Wren', last: 'Hesper' }),
    );
  });

  it('every situation: a warning shows exactly when the preview downs a hero', () => {
    for (const sit of SITUATIONS) {
      const state: GameState = { version: 1, run: null, battle: battleOf(sit) };
      const b = state.battle!;
      for (const a of rules.legalActions(state)) {
        if (a.type !== 'ability') continue;
        const p = rules.previewAction(state, a);
        const downed = new Set(p.events.flatMap((e) => (e.type === 'wrightDown' ? [e.unit] : [])));
        expect(
          heroDowns(b.units, p.events)
            .map((d) => d.id)
            .sort(),
        ).toEqual([...downed].sort());
      }
    }
  });
});

describe('fix26b: a bonus tag never leaves its star alone on a line', () => {
  it('the spaces beside ★ are unbreakable, in both languages', () => {
    for (const k of ['earns', 'plus', 'loses'] as const) {
      const out = keepStar(t(`battle.bonus.tag.${k}`));
      expect(out).not.toMatch(/ \u2605|\u2605 /);
      expect(out.replace(/\u00a0/g, ' ')).toBe(t(`battle.bonus.tag.${k}`));
    }
    expect(keepStar('Consigue \u2605')).toBe('Consigue\u00a0\u2605');
  });
});
