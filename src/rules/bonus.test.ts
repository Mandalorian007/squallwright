// depth24 (D-087): the bonus goal (third star) and the peak moment, read from the battle's events.

import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { bonusLive, bonusRank, bonusShift, killsOf, noteBonus, peakOf } from './bonus';
import { battleGoals, battleStars, bonusChip, starsInReach } from './goals';
import { createRules } from './index';
import type { BattleState, BonusDef, Coord, GameEvent, GameState } from './types';

const at = (x: number, y: number): Coord => ({ x, y });
const death = (unit: string, x = 1, y = 1): GameEvent => ({
  type: 'death',
  unit,
  at: at(x, y),
  side: 'drowned',
  def: 'beetle',
});
const dmg = (
  unit: string,
  source: Extract<GameEvent, { type: 'damage' }>['source'],
  x = 1,
  y = 1,
  mods: Extract<GameEvent, { type: 'damage' }>['mods'] = [],
  amount = 3,
): GameEvent => ({
  type: 'damage',
  unit,
  at: at(x, y),
  source,
  base: amount,
  amount,
  hpBefore: amount,
  hpAfter: 0,
  mods,
});
const strike = (x: number, y: number): GameEvent => ({
  type: 'strike',
  at: at(x, y),
  source: 'bolt',
  from: null,
});
const step = (s: Extract<GameEvent, { type: 'step' }>['step']): GameEvent => ({
  type: 'step',
  step: s,
  turn: 2,
});

type Goalish = Parameters<typeof battleGoals>[0];
function b(bonus: BonusDef | null, o: Partial<Goalish> = {}): BattleState {
  return {
    kind: 'battle',
    turn: 2,
    turnLimit: 5,
    phase: 'player',
    stats: { kills: 0, housesHit: 0, wrightDamage: 0, wrightsDown: 0 },
    spawnSchedule: [0, 1, 0, 0],
    ...(bonus ? { bonus: { ...bonus, count: 0 } } : {}),
    ...o,
  } as BattleState;
}

/** Fold `events` (one action) into a battle with `bonus` and say where the chip stands. */
function noted(bonus: BonusDef, events: GameEvent[], strikeAction = true) {
  const s = b(bonus);
  noteBonus(s, events, strikeAction);
  return s;
}

describe('killsOf: how each Drowned died', () => {
  it('reads falls, feeds, bumps, crushes, shatters, chains and the weather step', () => {
    const ev: GameEvent[] = [
      { type: 'fall', unit: 'a', at: at(0, 0) },
      death('a'),
      { type: 'eaten', unit: 'b', by: 'm', from: at(2, 2) },
      death('b'),
      {
        type: 'bump',
        unit: 'c',
        at: at(3, 3),
        dir: 'E',
        into: { kind: 'unit', unit: 'd', at: at(4, 3) },
      },
      dmg('c', 'bump'),
      death('c'),
      dmg('e', 'bump'),
      death('e'),
      strike(5, 5),
      dmg('f', 'bolt', 5, 5, ['shatter']),
      death('f'),
      strike(6, 6),
      dmg('g', 'bolt', 6, 6),
      death('g'),
      dmg('h', 'bolt', 6, 7),
      death('h'),
      step('weather'),
      dmg('i', 'squall'),
      death('i'),
      step('drowned'),
      dmg('j', 'attack'),
      death('j'),
    ];
    const got = Object.fromEntries(killsOf(ev).map((k) => [k.unit, [...k.causes].sort()]));
    expect(got).toEqual({
      a: ['fall'],
      b: ['feed'],
      c: ['bump', 'crush'],
      e: ['bump'],
      f: ['shatter'],
      g: [],
      h: ['chain'],
      i: ['weather'],
      j: [],
    });
  });

  it('never counts a hero going down as a kill', () => {
    expect(
      killsOf([{ type: 'death', unit: 'wren', at: at(0, 0), side: 'wright', def: 'wren' }]),
    ).toEqual([]);
  });
});

describe('noteBonus: each goal kind', () => {
  it('multiKill: one strike that kills 2', () => {
    expect(noted({ kind: 'multiKill', n: 2 }, [death('a')]).bonus).toMatchObject({
      count: 1,
    });
    expect(noted({ kind: 'multiKill', n: 2 }, [death('a'), death('b')]).bonus?.done).toBe(true);
    // The Drowned's turn is no strike, however many die in it.
    expect(noted({ kind: 'multiKill', n: 2 }, [death('a'), death('b')], false).bonus?.done).toBe(
      undefined,
    );
  });

  it('noHurt: any hero losing HP (or going down) fails it; a grounded 0 does not', () => {
    expect(noted({ kind: 'noHurt' }, [dmg('wren', 'squall', 0, 0, ['grounded'], 0)]).bonus).toEqual(
      { kind: 'noHurt', count: 0 },
    );
    expect(noted({ kind: 'noHurt' }, [dmg('osric', 'attack')]).bonus?.failed).toBe(true);
    expect(noted({ kind: 'noHurt' }, [{ type: 'wrightDown', unit: 'hesper' }]).bonus?.failed).toBe(
      true,
    );
    expect(noted({ kind: 'noHurt' }, [dmg('d1', 'bolt')]).bonus?.failed).toBe(undefined);
  });

  it('the counting kinds add up across actions until met', () => {
    const s = b({ kind: 'fallKill', n: 2 });
    noteBonus(s, [{ type: 'fall', unit: 'a', at: at(0, 0) }, death('a')], true);
    expect(s.bonus).toMatchObject({ count: 1 });
    expect(s.bonus?.done).toBeUndefined();
    noteBonus(s, [{ type: 'fall', unit: 'b', at: at(0, 0) }, death('b')], false);
    expect(s.bonus).toMatchObject({ count: 2, done: true });
  });

  it.each([
    ['weatherKill', [step('weather'), dmg('a', 'squall'), death('a')]],
    ['feedKill', [{ type: 'eaten', unit: 'a', by: 'm', from: at(0, 0) }, death('a')]],
    ['bumpKill', [dmg('a', 'bump'), death('a')]],
    [
      'crushKill',
      [
        {
          type: 'bump',
          unit: 'a',
          at: at(0, 0),
          dir: 'E',
          into: { kind: 'unit', unit: 'b', at: at(1, 0) },
        },
        dmg('b', 'bump'),
        death('b'),
      ],
    ],
    ['shatterKill', [strike(1, 1), dmg('a', 'bolt', 1, 1, ['shatter']), death('a')]],
    ['chainKill', [strike(0, 0), dmg('a', 'bolt', 0, 1), death('a')]],
  ] as const)('%s: met by one such kill', (kind, events) => {
    expect(noted({ kind, n: 1 }, [...events] as GameEvent[]).bonus?.done).toBe(true);
    // ... and not by a plain kill.
    expect(noted({ kind, n: 1 }, [dmg('z', 'gust'), death('z')]).bonus?.done).toBeUndefined();
  });

  it('a met goal stays met; quick reads the turn, not the events', () => {
    const s = b({ kind: 'chainKill', n: 1 });
    noteBonus(s, [strike(0, 0), dmg('a', 'bolt', 0, 1), death('a')], true);
    noteBonus(s, [dmg('wren', 'attack')], false);
    expect(s.bonus?.done).toBe(true);
    const q = noted({ kind: 'quick', turn: 3 }, [death('a'), death('b')]);
    expect(q.bonus).toEqual({ kind: 'quick', turn: 3, count: 0 });
  });
});

describe('goals and stars with a bonus goal (D-087: the bonus is the third star)', () => {
  it('stars are 1 for the win, +1 no house hit, +1 the bonus', () => {
    const met = b({ kind: 'multiKill', n: 2 }, { phase: 'won' });
    met.bonus!.done = true;
    expect(battleGoals(met).map((g) => [g.id, g.state])).toEqual([
      ['houses', 'met'],
      ['bonus', 'met'],
    ]);
    expect(battleStars(met)).toBe(3);
    const not = b({ kind: 'multiKill', n: 2 }, { phase: 'won' });
    expect(battleStars(not)).toBe(2);
    expect(battleGoals(not)[1]?.state).toBe('missed');
  });

  it('the chip: pending, done as soon as it is met, failed once it cannot be', () => {
    const s = b({ kind: 'shatterKill', n: 1 });
    expect(bonusChip(s)).toBe('pending');
    s.bonus!.done = true;
    expect(bonusChip(s)).toBe('done');
    expect(starsInReach(s)).toBe(3);
    const q = b({ kind: 'quick', turn: 3 }, { turn: 4 });
    expect(bonusChip(q)).toBe('failed');
    expect(starsInReach(q)).toBe(2);
    expect(bonusChip(b({ kind: 'quick', turn: 3 }, { turn: 3, phase: 'won' }))).toBe('done');
    const hurt = b({ kind: 'noHurt' });
    hurt.bonus!.failed = true;
    expect(bonusChip(hurt)).toBe('failed');
    expect(bonusChip(b({ kind: 'noHurt' }))).toBe('pending');
    // Lost: a goal not met is missed.
    expect(bonusChip(b({ kind: 'fallKill' }, { phase: 'lost' }))).toBe('failed');
  });

  it('a battle saved before depth24 (no bonus) keeps its old third star', () => {
    const old = b(null, { kind: 'battle', phase: 'won', turn: 3 });
    expect(battleGoals(old).map((g) => g.id)).toEqual(['houses', 'quick']);
    expect(battleStars(old)).toBe(3);
    expect(bonusChip(old)).toBeNull();
    const boss = b(null, { kind: 'boss', turnLimit: 0, phase: 'won' });
    expect(battleGoals(boss).map((g) => g.id)).toEqual(['houses', 'heroes']);
  });
});

describe('peakOf: the set-piece', () => {
  it('a double, a chain, a crush and a weather kill; a single plain kill is none', () => {
    expect(peakOf([death('a'), death('b')], true)).toEqual({ kind: 'double', n: 2 });
    expect(peakOf([death('a'), death('b'), death('c')], true)).toEqual({ kind: 'chain', n: 3 });
    expect(peakOf([death('a'), death('b')], false)).toBeNull();
    expect(peakOf([dmg('a', 'bolt'), death('a')], true)).toBeNull();
    expect(
      peakOf(
        [
          {
            type: 'bump',
            unit: 'a',
            at: at(0, 0),
            dir: 'E',
            into: { kind: 'unit', unit: 'b', at: at(1, 0) },
          },
          dmg('b', 'bump'),
          death('b'),
        ],
        true,
      ),
    ).toEqual({ kind: 'crush', n: 1 });
    expect(peakOf([step('weather'), dmg('a', 'squall'), death('a')], false)).toEqual({
      kind: 'weather',
      n: 1,
    });
  });
});

describe('the bonus through the real rules', () => {
  const content = loadContent();
  const rules = createRules(content);

  it('a battle starts with its map bonus, and undo and endTurn keep the progress', () => {
    const map = content.maps['lantern-mere']!;
    let s: GameState = {
      version: 1,
      run: null,
      battle: rules.newBattle({ map, seed: 'bonus', glass: 7, glassMax: 7, upgrades: [] }),
    };
    expect(s.battle?.bonus).toEqual({ kind: 'multiKill', n: 2, count: 0 });
    s = rules.applyAction(s, { type: 'confirmDeploy' }).state;
    // Pretend an earlier strike met it; an endTurn carries it into the new turn's snapshot.
    s.battle!.bonus = { kind: 'multiKill', n: 2, count: 2, done: true };
    s = rules.applyAction(s, { type: 'endTurn' }).state;
    expect(s.battle?.bonus?.done).toBe(true);
    expect(s.battle?.turnStart?.bonus?.done).toBe(true);
    const move = rules.legalActions(s).find((a) => a.type === 'move' || a.type === 'ability');
    if (move) {
      const moved = rules.applyAction(s, move).state;
      const undone = rules.applyAction(moved, { type: 'undo' }).state;
      expect(undone.battle?.bonus?.done).toBe(true);
    }
  });

  it('every content map a player meets has a bonus the rules can fold', () => {
    for (const m of Object.values(content.maps)) {
      if (m.dev) continue;
      expect(m.bonus, m.id).toBeDefined();
    }
  });
});

// fix25a (panel23c): what a previewed action does to the bonus, for the preview tag and the Hint.
describe('bonusShift: earns, +1, loses or nothing', () => {
  const p = (o: Partial<NonNullable<BattleState['bonus']>>, base: BonusDef) =>
    ({ ...base, count: 0, ...o }) as NonNullable<BattleState['bonus']>;
  it('a counting goal: +1 short of its count, earns on the last one', () => {
    const def: BonusDef = { kind: 'fallKill', n: 2 };
    const before = b(def);
    expect(bonusShift(before, b(def, { bonus: p({ count: 1 }, def) }))).toBe('plus');
    const one = b(def, { bonus: p({ count: 1 }, def) });
    expect(bonusShift(one, b(def, { bonus: p({ count: 2, done: true }, def) }))).toBe('earns');
    expect(bonusShift(before, b(def))).toBeNull();
  });
  it('multiKill never says +1 for a lone kill (it wants them in one strike)', () => {
    const def: BonusDef = { kind: 'multiKill', n: 2 };
    expect(bonusShift(b(def), b(def, { bonus: p({ count: 1 }, def) }))).toBeNull();
    expect(bonusShift(b(def), b(def, { bonus: p({ count: 2, done: true }, def) }))).toBe('earns');
  });
  it('noHurt: a hero hurt loses it; the win with no hero hurt earns it', () => {
    const def: BonusDef = { kind: 'noHurt' };
    expect(bonusShift(b(def), b(def, { bonus: p({ failed: true }, def) }))).toBe('loses');
    expect(bonusShift(b(def), b(def, { phase: 'won' }))).toBe('earns');
  });
  it('quick: the turn passing its limit loses it; a win in time earns it', () => {
    const def: BonusDef = { kind: 'quick', turn: 3 };
    const t3 = b(def, { turn: 3 });
    expect(bonusShift(t3, b(def, { turn: 4 }))).toBe('loses');
    expect(bonusShift(t3, b(def, { turn: 3, phase: 'won' }))).toBe('earns');
    expect(bonusShift(b(def, { turn: 2 }), b(def, { turn: 3 }))).toBeNull();
  });
  it('fix26a (bug 1): a move that ends the battle with a counting goal short loses it', () => {
    const def: BonusDef = { kind: 'fallKill', n: 1 };
    expect(bonusShift(b(def), b(def, { phase: 'won' }))).toBe('loses');
    expect(bonusShift(b(def), b(def, { phase: 'lost' }))).toBe('loses');
    // The winning blow that is also the last drop earns it.
    expect(
      bonusShift(b(def), b(def, { phase: 'won', bonus: p({ count: 1, done: true }, def) })),
    ).toBe('earns');
    const multi: BonusDef = { kind: 'multiKill', n: 2 };
    expect(bonusShift(b(multi), b(multi, { phase: 'won' }))).toBe('loses');
    // quick and noHurt: a lost battle loses them too.
    expect(bonusShift(b({ kind: 'noHurt' }), b({ kind: 'noHurt' }, { phase: 'lost' }))).toBe(
      'loses',
    );
    const q: BonusDef = { kind: 'quick', turn: 3 };
    expect(bonusShift(b(q, { turn: 2 }), b(q, { turn: 2, phase: 'lost' }))).toBe('loses');
  });
  it('a goal already met or missed shifts no more; no goal, no shift', () => {
    const def: BonusDef = { kind: 'fallKill', n: 1 };
    const met = b(def, { bonus: p({ count: 1, done: true }, def) });
    expect(bonusShift(met, met)).toBeNull();
    expect(bonusShift(b(null), b(null))).toBeNull();
    expect(bonusShift(b(def), null)).toBeNull();
  });
  it('bonusLive: still to play for (not met, not missed)', () => {
    const def: BonusDef = { kind: 'shatterKill', n: 1 };
    expect(bonusLive(b(def))).toBe(true);
    expect(bonusLive(b(def, { bonus: p({ count: 1, done: true }, def) }))).toBe(false);
    expect(bonusLive(b({ kind: 'quick', turn: 2 }, { turn: 3 }))).toBe(false);
    expect(
      bonusLive(b({ kind: 'noHurt' }, { bonus: p({ failed: true }, { kind: 'noHurt' }) })),
    ).toBe(false);
    expect(bonusLive(b(null))).toBe(false);
  });
});

describe('bonusRank: the Hint tie-break order', () => {
  it('earns > +1 > nothing > loses', () => {
    const r = (['earns', 'plus', null, 'loses'] as const).map(bonusRank);
    expect(r).toEqual([...r].sort((a, b) => b - a));
    expect(new Set(r).size).toBe(4);
  });
});
