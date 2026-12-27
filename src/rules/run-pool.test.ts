// regions2: the run's shape after the Gale Cliffs and Rime Fens pools grew. A run is still 9
// battles (D-041); each of those regions plays one battle before its boss, drawn from a bigger
// pool by the run's seed, so replays see different boards.

import { describe, expect, test } from 'vitest';
import { loadContent } from '../content';
import { newRun, regionMaps } from './run';

const content = loadContent();
const SEEDS = Array.from({ length: 400 }, (_, i) => `pool-${i}`);

describe('run structure (D-041, regions2)', () => {
  test('a run is 9 battles: Reedwater 3 + boss, Gale Cliffs 1 + boss, Rime Fens 1 + boss, the Eye', () => {
    const g = newRun(content, { seed: 'shape', mode: 'standard', date: null });
    const lens = Object.fromEntries(
      Object.entries(g.run!.regionMaps).map(([id, maps]) => [id, maps.length]),
    );
    expect(lens).toEqual({ reedwater: 4, 'gale-cliffs': 2, 'rime-fens': 2, 'drowned-bay': 1 });
    expect(Object.values(lens).reduce((a, b) => a + b, 0)).toBe(9);
  });

  for (const id of ['gale-cliffs', 'rime-fens'] as const) {
    const region = content.regions[id]!;

    test(`${id}: one pool battle, then the boss, for every seed`, () => {
      for (const seed of SEEDS.slice(0, 50)) {
        const maps = regionMaps(seed, region);
        expect(maps).toHaveLength(2);
        expect(region.mapPool).toContain(maps[0]);
        expect(maps[1]).toBe(region.bossMap);
      }
    });

    test(`${id}: every map in its pool of ${region.mapPool.length} comes up, about evenly`, () => {
      expect(region.mapPool.length).toBeGreaterThanOrEqual(7);
      const count = new Map<string, number>();
      for (const seed of SEEDS) {
        const m = regionMaps(seed, region)[0]!;
        count.set(m, (count.get(m) ?? 0) + 1);
      }
      expect([...count.keys()].sort()).toEqual([...region.mapPool].sort());
      const fair = SEEDS.length / region.mapPool.length;
      for (const [m, n] of count) expect(n, m).toBeGreaterThan(fair / 2);
    });

    test(`${id}: two runs in a row rarely share the board`, () => {
      let same = 0;
      for (let i = 1; i < SEEDS.length; i++)
        if (regionMaps(SEEDS[i]!, region)[0] === regionMaps(SEEDS[i - 1]!, region)[0]) same++;
      expect(same / (SEEDS.length - 1)).toBeLessThan(0.25);
    });
  }
});
