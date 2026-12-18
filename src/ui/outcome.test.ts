import { describe, expect, it } from 'vitest';
import { loadContent, setupForMap } from '../content';
import { createRules } from '../rules';
import { SITUATIONS } from '../rules/situations/fixtures';
import type { GameEvent, GameState } from '../rules/types';
import { outcomeChips, outcomeWords } from './outcome';
import { battleOf } from './testing';

const rules = createRules(loadContent());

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
        const said = [...words.matchAll(/kills (\d+ )?/gi)].reduce(
          (n, m) => n + (m[1] ? Number(m[1]) : 1),
          0,
        );
        expect(said).toBe(kills);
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
        expect(words === 'Touches no one').toBe(!touched);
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
    expect(words).toMatch(
      /^Hits the \w[\w ]* for 2 · pushes the \w[\w ]* [a-z-]+ · hits Wren for 1$/,
    );
    const killed = outcomeWords(b, [
      dmg(foe.id, 2),
      { type: 'death', unit: foe.id, at, side: 'drowned', def: foe.def },
    ]);
    expect(killed).toMatch(/^Kills the \w[\w ]*$/);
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
    expect(outcomeWords(b, [hit(4), death])).toMatch(/^Shatters and kills the \w[\w ]*$/);
    expect(outcomeWords(b, [hit(3)])).toMatch(/^Shatters the \w[\w ]* for 3$/);
    expect(outcomeWords(b, [hit(3, 'bump')])).toMatch(/bumps and shatters, takes 3$/);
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
    expect(outcomeWords(b, [step('gust'), step('slide'), step('slide')])).toMatch(
      /^Pushes the \w[\w ]* 3 tiles down-right on ice$/,
    );
    expect(outcomeWords(b, [step('draft'), step('draft')], 'pulls')).toMatch(
      /^Pulls the \w[\w ]* 2 tiles down-right$/,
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
    expect(outcomeWords(b, [bump])).toMatch(/^The \w[\w ]* bumps, takes 1$/);
    expect(outcomeWords(b, [step('gust'), bump])).toMatch(
      /^Pushes the \w[\w ]* down-right · the \w[\w ]* bumps, takes 1$/,
    );
    expect(outcomeWords(b, [{ type: 'pushEdge', unit: foe.id, at, dir: 'E' }])).toBe(
      'Nothing moves',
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
    expect(outcomeWords(b, p.events)).toMatch(/^Breaks the Maelstrom · wakes the Engine/);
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
      { icon: null, text: 'No effect', tone: 'plain', kind: 'none' },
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
  });
});
