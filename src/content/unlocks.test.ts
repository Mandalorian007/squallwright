// unlocks21 (D-074): the star unlock table and its validation.
import { describe, expect, it } from 'vitest';
import { battleList, emptyBattles, listTotal } from '../game/battles';
import { loadContent } from './index';
import { UNLOCKS_RAW, type UnlockTable, unlockTable, validateUnlocks } from './unlocks';

const content = loadContent();
const table = unlockTable(content.upgrades);
const good = (): UnlockTable => structuredClone(UNLOCKS_RAW) as unknown as UnlockTable;

describe('unlocks.json (unlocks21)', () => {
  it('is valid and not empty', () => {
    expect(validateUnlocks(good(), content.upgrades)).toEqual([]);
    expect(table.unlocks.length).toBeGreaterThanOrEqual(4);
  });

  it('the first unlock is reachable in one good run; the last is short of every star', () => {
    // A run is 9 battles at up to 3 stars: a player 3-starring a third of it reaches the first.
    expect(table.unlocks[0]!.stars).toBeLessThanOrEqual(9);
    const max = listTotal(battleList(content, emptyBattles())).of;
    expect(table.unlocks[table.unlocks.length - 1]!.stars).toBeLessThan(max);
  });

  it('every extra upgrade and every scheme is earned by exactly one unlock', () => {
    const ups = table.unlocks.flatMap((u) => (u.upgrade ? [u.upgrade] : [])).sort();
    const extras = Object.values(content.upgrades)
      .filter((u) => u.extra)
      .map((u) => u.id)
      .sort();
    expect(ups).toEqual(extras);
    const schemes = table.unlocks.flatMap((u) => (u.scheme ? [u.scheme] : [])).sort();
    expect(schemes).toEqual(Object.keys(table.schemes).sort());
  });

  it('rejects bad tables', () => {
    const bad = (f: (t: UnlockTable) => void) => {
      const t = good();
      f(t);
      return validateUnlocks(t, content.upgrades).length;
    };
    expect(bad((t) => ((t.unlocks[1] as { stars: number }).stars = 1))).toBeGreaterThan(0);
    expect(bad((t) => ((t.unlocks[0] as { upgrade?: string }).upgrade = 'arc'))).toBeGreaterThan(0);
    expect(bad((t) => ((t.unlocks[0] as { scheme?: string }).scheme = 'dusk'))).toBeGreaterThan(0);
    expect(
      bad((t) => ((t.schemes as Record<string, { tint: unknown }>).dusk!.tint = [3, 1, 1])),
    ).toBeGreaterThan(0);
    expect(bad((t) => t.unlocks.pop())).toBeGreaterThan(0);
    expect(bad((t) => ((t as { version: number }).version = 2))).toBeGreaterThan(0);
  });
});
