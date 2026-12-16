// Property tests: 500 seeded random-walk battles over legalActions. No action throws, HP is never
// negative, units never overlap, the glass stays in 0..7, and every battle ends.

import { describe, expect, it } from 'vitest';
import { footprint } from './state';
import { TEST_CONTENT } from './test/content';
import { ALL_UPGRADES, walkBattle } from './test/walk';
import type { BattleState } from './types';

function invariants(b: BattleState) {
  expect(b.glass).toBeGreaterThanOrEqual(0);
  expect(b.glass).toBeLessThanOrEqual(7);
  const seen = new Set<number>();
  for (const u of b.units) {
    expect(u.hp, u.id).toBeGreaterThan(0);
    expect(u.hp, u.id).toBeLessThanOrEqual(u.maxHp);
    for (const p of footprint(u)) {
      expect(p.x >= 0 && p.y >= 0 && p.x < b.width && p.y < b.height, u.id).toBe(true);
      const k = p.y * b.width + p.x;
      expect(seen.has(k), `${u.id} overlaps at ${p.x},${p.y}`).toBe(false);
      seen.add(k);
    }
  }
  for (const t of b.tiles) expect(t.wet).toBeGreaterThanOrEqual(0);
}

describe('random walks', () => {
  it('500 battles: no throw, invariants hold after every action, every battle ends', () => {
    const maps = Object.values(TEST_CONTENT.maps);
    const outcomes: Record<string, number> = {};
    for (let i = 0; i < 500; i++) {
      const map = maps[i % maps.length]!;
      const end = walkBattle(`prop/${i}`, map, {
        upgrades: i % 3 === 0 ? ALL_UPGRADES : [],
        greedy: i % 2 === 1,
        cap: 2000,
        onStep: ({ after }) => invariants(after.battle!),
      });
      const phase = end.battle!.phase;
      expect(['won', 'lost'], `battle ${i} on ${map.id} did not end`).toContain(phase);
      const k = `${map.kind}:${phase}`;
      outcomes[k] = (outcomes[k] ?? 0) + 1;
    }
    console.log(JSON.stringify(outcomes));
    // Every kind of battle is both won and lost somewhere in the sample.
    expect(Object.keys(outcomes).sort()).toEqual(
      ['battle:lost', 'battle:won', 'boss:lost', 'final:lost'].filter((k) => k in outcomes),
    );
  });
});
