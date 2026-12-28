import { describe, expect, it } from 'vitest';
import { loadContent } from '../content';
import { type BattleRecord, battleList, type ListContent, withWin } from './battles';
import { BOSS_COST, goalCost, pickOneMore, REGION_STEP, starsToUnlock } from './one-more';

const content: ListContent = {
  regions: {
    r1: { id: 'r1', name: 'Reedwater', mapPool: ['a', 'b'], bossMap: 'boss1' },
    r2: { id: 'r2', name: 'Saltmarsh', mapPool: ['c', 'd'], bossMap: null },
  },
  maps: {
    a: { id: 'a', name: 'Floodmeadow', kind: 'battle', bonus: { kind: 'fallKill' } },
    b: { id: 'b', name: 'Millrace', kind: 'battle', bonus: { kind: 'noHurt' } },
    boss1: { id: 'boss1', name: 'The Anchor', kind: 'boss', bonus: { kind: 'shatterKill' } },
    c: { id: 'c', name: 'Salt Flats', kind: 'battle', bonus: { kind: 'shatterKill' } },
    d: { id: 'd', name: 'Old Quay', kind: 'battle', bonus: { kind: 'multiKill', n: 3 } },
  },
};

const rec = (best: BattleRecord['best'], met?: BattleRecord['met']): BattleRecord =>
  met ? { version: 1, best, met } : { version: 1, best };
const pick = (r: BattleRecord, skip?: string) => pickOneMore(battleList(content, r), skip);

describe('pickOneMore (hook28)', () => {
  it('nothing won, or everything at three stars: no next step', () => {
    expect(pick(rec({}))).toBeNull();
    expect(pick(rec({ a: 3, b: 3 }))).toBeNull();
  });

  it('names the goal still to earn from the record (met)', () => {
    const p = pick(rec({ a: 2 }, { a: ['houses'] }));
    expect(p).toMatchObject({ mapId: 'a', name: 'Floodmeadow', best: 2, goal: 'bonus' });
    expect(p?.bonus).toEqual({ kind: 'fallKill' });
  });

  it('a battle missing both stars offers its cheaper one', () => {
    // a: houses (2) or a chasm drop (1): the drop. b: houses (2) or no hero hurt (3.5): houses.
    expect(pick(rec({ a: 1 }))).toMatchObject({ mapId: 'a', goal: 'bonus' });
    expect(pick(rec({ b: 1 }))).toMatchObject({ mapId: 'b', goal: 'houses' });
  });

  it('picks the cheapest across battles: an easy kill beats a hard condition', () => {
    // a still needs its chasm drop; b only "no hero hurt".
    const p = pick(rec({ a: 2, b: 2 }, { a: ['houses'], b: ['houses'] }));
    expect(p?.mapId).toBe('a');
    // With a done, b is what is left.
    expect(pick(rec({ a: 3, b: 2 }, { b: ['houses'] }))?.mapId).toBe('b');
  });

  it('an earlier region is cheaper than a later one with the same goal, a boss dearer', () => {
    const p = pick(rec({ boss1: 2, c: 2 }, { boss1: ['houses'], c: ['houses'] }));
    // boss1: 1 + boss; c: 1 + one region.
    expect(REGION_STEP).toBeLessThan(BOSS_COST);
    expect(p?.mapId).toBe('c');
  });

  it('a two-star win saved before goals were kept is still offered, unnamed', () => {
    const p = pick(rec({ b: 2 }));
    expect(p).toMatchObject({ mapId: 'b', goal: null });
    expect(p?.bonus).toBeUndefined();
  });

  it('never offers a battle that is not won, and ties keep the list order', () => {
    const p = pick(rec({ a: 2, c: 2 }, { a: ['bonus'], c: ['bonus'] }));
    expect(p).toMatchObject({ mapId: 'a', goal: 'houses' });
    expect(pick(rec({ d: 1 }))?.mapId).toBe('d');
  });

  it('skips the battle just played when there is another, else offers it again', () => {
    const r = rec({ a: 2, b: 2 }, { a: ['houses'], b: ['houses'] });
    expect(pick(r, 'a')?.mapId).toBe('b');
    expect(pick(rec({ a: 2 }, { a: ['houses'] }), 'a')?.mapId).toBe('a');
  });

  it('follows the record as stars are won', () => {
    let r = rec({ a: 1 });
    expect(pick(r)?.goal).toBe('bonus');
    r = withWin(r, 'a', 2, ['bonus']);
    expect(pick(r)).toMatchObject({ mapId: 'a', goal: 'houses', best: 2 });
    r = withWin(r, 'a', 3, ['houses', 'bonus']);
    expect(pick(r)).toBeNull();
  });

  it('works on the shipped content: a one-star first battle has a next step', () => {
    const pack = loadContent();
    const first = Object.values(pack.regions)[0]!.mapPool[0]!;
    const p = pickOneMore(battleList(pack, rec({ [first]: 1 })));
    expect(p?.mapId).toBe(first);
    expect(p?.goal).not.toBeNull();
  });
});

describe('goalCost, starsToUnlock (hook28)', () => {
  it('a bigger count costs more', () => {
    expect(goalCost('bonus', { kind: 'fallKill', n: 2 })).toBeGreaterThan(
      goalCost('bonus', { kind: 'fallKill' }),
    );
    expect(goalCost('bonus', { kind: 'multiKill', n: 3 })).toBeGreaterThan(
      goalCost('bonus', { kind: 'multiKill', n: 2 }),
    );
  });

  it('stars to the next unlock', () => {
    expect(starsToUnlock({ got: 2, need: 6 })).toBe(4);
    expect(starsToUnlock(null)).toBeNull();
  });
});
